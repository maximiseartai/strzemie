/**
 * Wyniki układu i to, co ekran z nich czyta. Wewnątrz wszystko jest w kN, m i radianach, a funkcje na zewnątrz oddają ugięcia w mm
 * i obroty w mrad, tak jak belka. Wykres jest wielomianem w każdym przedziale, więc ekran sam wybiera, ile punktów narysuje.
 */
import type { SilyWewnetrzne, Tablica, Uwaga } from '@strzemie/silnik';
import type { Model } from './model.ts';
import type { Uklad } from './schemat.ts';
import type { UkladZmienny, Wyznaczalnosc } from './statyka/niezmiennosc.ts';
import type { RozlozoneObciazenia } from './statyka/obciazenia.ts';
import { NA_PRZEDZIAL, WIELKOSCI, WSPOLCZYNNIKI, type Wielkosc } from './statyka/pret.ts';
import type { Stan } from './statyka/rozwiaz.ts';

/** Układ, który stoi. Stany mają kolejność `uklad.przypadki`, każdy ze współczynnikiem 1. */
export interface Policzony {
  ok: true;
  model: Model;
  stany: Stan[];
  obciazenia: RozlozoneObciazenia;
  /** Numer pierwszego przedziału każdego pręta. */
  przedzialy: Int32Array;
  wyznaczalnosc: Wyznaczalnosc;
  modelWPlaszczyznie?: Model;
  /** Największa niezrównoważona siła w węźle względem największej w układzie. */
  niedokladnosc: number;
  uwagi: Uwaga[];
}

/** Układ, którego nie da się policzyć, to zwykły wynik z powodem. `mechanizm` ma ten, który nie stoi. */
export type WynikUkladu = Policzony | { ok: false; uwagi: Uwaga[]; mechanizm: UkladZmienny | null };

/** Suma stanów z mnożnikami. Działa też na wynikach poprzednich sum. */
export function zlozStany(stany: readonly Stan[], mnozniki: ArrayLike<number>): Stan {
  const suma = (pole: keyof Stan): Float64Array => {
    const wynik = new Float64Array(stany[0]![pole].length);
    stany.forEach((s, k) => {
      const c = mnozniki[k]!;
      const t = s[pole];
      if (c !== 0) for (let i = 0; i < wynik.length; i++) wynik[i]! += c * t[i]!;
    });
    return wynik;
  };
  return { ruch: suma('ruch'), reakcje: suma('reakcje'), konce: suma('konce'), laczniki: suma('laczniki'), W: suma('W') };
}

/** Wszystkie obciążenia tak, jak je położono. Ze schematów, które się wykluczają, działa pierwszy. */
export const mnoznikiTeraz = (przypadki: Uklad['przypadki']): number[] => przypadki.map(({ grupa }, k) => Number(grupa === undefined || przypadki.findIndex((p) => p.grupa === grupa) === k));

export const stanTeraz = ({ stany, model: { uklad: { przypadki } } }: Policzony): Stan => {
  const mnozniki = mnoznikiTeraz(przypadki);

  return zlozStany(stany, stany.map((_, k) => mnozniki[k] ?? 1));
};

export function stanKombinacji({ stany, model: { uklad } }: Policzony, idKombinacji: string): Stan {
  const { mnozniki } = uklad.kombinacje!.find((k) => k.id === idKombinacji)!;
  return zlozStany(stany, uklad.przypadki.map((p) => mnozniki[p.id] ?? 0));
}

// --- Wielomiany ---

/** Kawałek pręta, na którym wykres jest jednym wielomianem zmiennej t = x − od. */
export interface Przedzial {
  od: number;
  do: number;
  /** Współczynniki przy t⁰, t¹, … t⁵. */
  a: Float64Array;
}

export function przedzialyPreta({ przedzialy, obciazenia: { granice } }: Policzony, { W }: Stan, nr: number, wielkosc: Wielkosc): Przedzial[] {
  const g = granice[nr]!;
  const q = WIELKOSCI.indexOf(wielkosc) * WSPOLCZYNNIKI;
  return Array.from({ length: g.length - 1 }, (_, j) => {
    const i = (przedzialy[nr]! + j) * NA_PRZEDZIAL + q;
    return { od: g[j]!, do: g[j + 1]!, a: W.subarray(i, i + WSPOLCZYNNIKI) };
  });
}

export function wartosc(a: Float64Array, t: number): number {
  let s = 0;
  for (let k = a.length - 1; k >= 0; k--) s = s * t + a[k]!;
  return s;
}

export const pochodna = (a: Float64Array): Float64Array => Float64Array.from({ length: a.length - 1 }, (_, k) => (k + 1) * a[k + 1]!);

const POLOWIENIA = 60;

/** Miejsca zerowe wielomianu wewnątrz (0, h). Między kolejnymi miejscami zerowymi pochodnej wielomian jest monotoniczny, więc ma najwyżej jedno. */
export function miejscaZerowe(a: Float64Array, h: number): number[] {
  const skala = a.reduce((s, v, k) => s + Math.abs(v) * h ** k, 0);
  if (skala === 0) return [];
  let stopien = a.length - 1;
  while (stopien > 0 && Math.abs(a[stopien]!) * h ** stopien < 1e-13 * skala) stopien--;
  if (stopien === 0) return [];
  if (stopien === 1) {
    const t = -a[0]! / a[1]!;
    return t > 0 && t < h ? [t] : [];
  }
  const w = a.subarray(0, stopien + 1);
  const punkty = [0, ...miejscaZerowe(pochodna(w), h), h];
  return punkty.slice(1).flatMap((prawy, i) => {
    let [p, q] = [punkty[i]!, prawy];
    const fp = wartosc(w, p);
    if (fp === 0) return p > 0 ? [p] : [];
    if (fp * wartosc(w, q) >= 0) return [];
    for (let k = 0; k < POLOWIENIA && q - p > 1e-14 * h; k++) {
      const s = (p + q) / 2;
      if (wartosc(w, s) * fp > 0) p = s;
      else q = s;
    }
    return [(p + q) / 2];
  });
}

export interface Skrajna {
  x: number;
  wartosc: number;
}

/** Najmniejsza i największa wartość na pręcie, dokładnie, także w środku przedziału. Jednostki wewnętrzne: kN, kNm, m, rad. */
export function skrajne(wynik: Policzony, stan: Stan, nr: number, wielkosc: Wielkosc): { min: Skrajna; max: Skrajna } {
  let [min, max]: [Skrajna, Skrajna] = [{ x: 0, wartosc: Infinity }, { x: 0, wartosc: -Infinity }];
  for (const { od, do: dokad, a } of przedzialyPreta(wynik, stan, nr, wielkosc)) {
    const h = dokad - od;
    for (const t of [0, ...miejscaZerowe(pochodna(a), h), h]) {
      const v = wartosc(a, t);
      if (v < min.wartosc) min = { x: od + t, wartosc: v };
      if (v > max.wartosc) max = { x: od + t, wartosc: v };
    }
  }
  return { min, max };
}

// --- Dla ekranu ---

/** Wykresy jednego pręta w stacjach, w tych samych typach i jednostkach co belka. W miejscu skoku stacja jest podwojona. */
export interface WykresPreta {
  x: Tablica;
  sily: SilyWewnetrzne & { N: Tablica; bok: { M: Tablica; V: Tablica } };
  /** W dół przekroju, w bok i wzdłuż pręta, mm. To przesunięcie w przestrzeni, razem z ruchem węzłów. */
  ugiecie: Tablica;
  ugiecieBok: Tablica;
  wzdluz: Tablica;
  /** mrad. */
  katSkrecenia: Tablica;
}

/** @param gestosc na ile części dzielimy przedział, w którym któryś wykres jest krzywy */
export function wykresPreta(wynik: Policzony, stan: Stan, nr: number, gestosc = 10): WykresPreta {
  const g = wynik.obciazenia.granice[nr]!;
  const ile = g.length - 1;
  const stacje: number[] = [];
  const przedzial: number[] = [];
  for (let j = 0; j < ile; j++) for (let i = 0; i <= gestosc; i++) { stacje.push(i === gestosc ? g[j + 1]! : g[j]! + ((g[j + 1]! - g[j]!) * i) / gestosc); przedzial.push(j); }
  return wStacjach(wynik, stan, nr, Float64Array.from(stacje), Int32Array.from(przedzial));
}

/** Wykresy w podanych stacjach. @param przedzial numer przedziału każdej stacji, bo na granicy decyduje, z której strony patrzymy */
export function wStacjach({ przedzialy, obciazenia: { granice } }: Policzony, { W }: Stan, nr: number, x: Float64Array, przedzial: Int32Array): WykresPreta {
  const g = granice[nr]!;
  const n = x.length;
  const kolumna = (wielkosc: Wielkosc, mnoznik = 1): Float64Array => {
    const q = WIELKOSCI.indexOf(wielkosc) * WSPOLCZYNNIKI;
    const t = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const j = przedzial[i]!;
      const p = (przedzialy[nr]! + j) * NA_PRZEDZIAL + q;
      const s = x[i]! - g[j]!;
      t[i] = mnoznik * (W[p]! + s * (W[p + 1]! + s * (W[p + 2]! + s * (W[p + 3]! + s * (W[p + 4]! + s * W[p + 5]!)))));
    }
    return t;
  };
  return {
    x,
    sily: { N: kolumna('N'), V: kolumna('V'), M: kolumna('M'), T: kolumna('T'), bok: { M: kolumna('Mbok'), V: kolumna('Vbok') } },
    ugiecie: kolumna('w', 1000), ugiecieBok: kolumna('wbok', 1000), wzdluz: kolumna('u', 1000), katSkrecenia: kolumna('fi', 1000),
  };
}

/** Przesunięcie osi pręta w `ile + 1` równych odstępach, w osiach globalnych, mm, po trzy liczby. Do rysowania odkształconej konstrukcji. */
export function osOdksztalcona({ model, przedzialy, obciazenia: { granice } }: Policzony, { W }: Stan, nr: number, ile = 12): Float32Array {
  const { osie: o, L } = model.prety[nr]!;
  const g = granice[nr]!;
  const wynik = new Float32Array(3 * (ile + 1));
  const [qu, qw, qb] = (['u', 'w', 'wbok'] as const).map((q) => WIELKOSCI.indexOf(q) * WSPOLCZYNNIKI) as [number, number, number];
  let j = 0;
  for (let i = 0; i <= ile; i++) {
    const x = (L * i) / ile;
    while (j < g.length - 2 && x > g[j + 1]!) j++;
    const p = (przedzialy[nr]! + j) * NA_PRZEDZIAL;
    const s = x - g[j]!;
    const w = (q: number) => 1000 * (W[p + q]! + s * (W[p + q + 1]! + s * (W[p + q + 2]! + s * (W[p + q + 3]! + s * (W[p + q + 4]! + s * W[p + q + 5]!)))));
    const [u, dol, bok] = [w(qu), w(qw), w(qb)];
    for (let k = 0; k < 3; k++) wynik[3 * i + k] = o[k]! * u - o[3 + k]! * dol + o[6 + k]! * bok;
  }
  return wynik;
}

type Trojka = [number, number, number];
export interface RuchWezla {
  /** mm. */
  przesuniecie: Trojka;
  /** mrad, prawoskrętnie wokół osi x, y, z. */
  obrot: Trojka;
}
export interface ReakcjaWezla {
  /** kN, siła działająca na układ, dodatnia w stronę dodatniej osi. */
  sila: Trojka;
  /** kNm, prawoskrętnie. */
  moment: Trojka;
}

const trojka = (t: Float64Array, i: number, mnoznik = 1): Trojka => [t[i]! * mnoznik, t[i + 1]! * mnoznik, t[i + 2]! * mnoznik];
export const ruchWezla = ({ ruch }: Stan, nr: number): RuchWezla => ({ przesuniecie: trojka(ruch, 6 * nr, 1000), obrot: trojka(ruch, 6 * nr + 3, 1000) });
export const reakcjaWezla = ({ reakcje }: Stan, nr: number): ReakcjaWezla => ({ sila: trojka(reakcje, 6 * nr), moment: trojka(reakcje, 6 * nr + 3) });
