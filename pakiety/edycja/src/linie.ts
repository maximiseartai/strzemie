/** Linie rzutu: co się dzieje z halą, gdy przesunie się jedną z nich, zmieni się ich liczbę albo wpisze wymiar. Czyste funkcje, metry. */
import { rowneOsie, siatkaRzutu, type Rzut } from '@strzemie/strop';

export type Rodzaj = 'slupy' | 'podciagi' | 'zebra';

/** Linia w rzucie. Krawędź hali też się przesuwa, a z nią wszystkie linie w środku. */
export type Linia = { co: Rodzaj; nr: number } | { co: 'krawedz'; os: 'x' | 'z' };

export const kluczLinii = (l: Linia): string => (l.co === 'krawedz' ? `krawedz-${l.os}` : `${l.co}-${l.nr}`);

const POLE = { slupy: 'osieSlupow', podciagi: 'osiePodciagow', zebra: 'osieZeber' } as const;

/** Bliżej dwie linie nie staną, m. */
const NAJBLIZEJ = 0.6;

const SIATKA = 0.05;

/** Z tej odległości linia sama trafia w równy podział i w oś słupa, m. */
const PRZYCIAGA = 0.16;

/** Hala mniejsza niż pokój i większa niż to, co oddziela się dylatacją, to zwykle pomyłka. */
export const HALA = { min: 3, max: 60 } as const;

const naSiatce = (v: number): number => Math.round(Math.round(v / SIATKA) * SIATKA * 1000) / 1000;

const mm = (v: number): number => Math.round(v * 1000) / 1000;

export const wymiarHali = (r: Rzut, os: 'x' | 'z'): number => ((os === 'x') === (r.podciagi === 'dlugosc') ? r.dlugosc : r.szerokosc);

const osLinii = (co: Rodzaj): 'x' | 'z' => (co === 'podciagi' ? 'z' : 'x');

export const miejsceLinii = (r: Rzut, l: Linia): number => (l.co === 'krawedz' ? wymiarHali(r, l.os) : r[POLE[l.co]][l.nr]!);

/** Żebra między słupami jadą razem z nimi, więc równy podział zostaje równy. */
function rozciagnij(zebra: readonly number[], przed: readonly number[], po: readonly number[]): number[] {
  return zebra.map((v) => {
    const i = Math.max(1, przed.findIndex((x) => x >= v - 1e-9));
    const [a, b, c, d] = [przed[i - 1]!, przed[i]!, po[i - 1]!, po[i]!];

    return mm(c + ((v - a) * (d - c)) / (b - a));
  });
}

/** Miejsce, w którym linia stanie. `wolno` = bez przyciągania, tylko w granicach. */
function przyciagnij(r: Rzut, l: Extract<Linia, { nr: number }>, v: number, wolno: boolean): number {
  const L = wymiarHali(r, osLinii(l.co));
  const lista = r[POLE[l.co]];
  const [lewo, prawo] = [lista[l.nr - 1] ?? 0, lista[l.nr + 1] ?? L];
  // Sąsiednie żebra ustępują słupowi, a żebro nie wyprzedzi sąsiada.
  const [od, dokad] = [lewo + NAJBLIZEJ, prawo - NAJBLIZEJ];
  const w = Math.min(Math.max(v, od), dokad);

  if (wolno) return mm(w);
  const magnesy = [(lewo + prawo) / 2, ...(l.co === 'zebra' ? r.osieSlupow : [])];
  const magnes = magnesy.filter((m) => m >= od && m <= dokad).sort((a, b) => Math.abs(a - w) - Math.abs(b - w))[0];

  return magnes !== undefined && Math.abs(magnes - w) < PRZYCIAGA ? mm(magnes) : naSiatce(w);
}

export function przesunLinie(r: Rzut, l: Linia, v: number, wolno = false): Rzut {
  if (l.co === 'krawedz') return ustawHale(r, l.os, wolno ? mm(v) : naSiatce(v));
  const w = przyciagnij(r, l, v, wolno);
  const lista = r[POLE[l.co]].map((x, i) => (i === l.nr ? w : x));

  if (lista[l.nr] === r[POLE[l.co]][l.nr]) return r;

  if (l.co !== 'slupy') return { ...r, [POLE[l.co]]: lista };
  const L = wymiarHali(r, 'x');

  return { ...r, osieSlupow: lista, osieZeber: rozciagnij(r.osieZeber, [0, ...r.osieSlupow, L], [0, ...lista, L]) };
}

/** Długość hali to zawsze dłuższy bok, więc żaden nie przejdzie na drugą stronę. */
export function ustawHale(r: Rzut, os: 'x' | 'z', v: number): Rzut {
  const dluzszy = (os === 'x') === (r.podciagi === 'dlugosc');
  const L = wymiarHali(r, os);
  const nowa = dluzszy ? Math.min(Math.max(v, r.szerokosc), HALA.max) : Math.min(Math.max(v, HALA.min), r.dlugosc);

  if (nowa === L) return r;
  const skala = (lista: readonly number[]) => lista.map((x) => mm((x * nowa) / L));

  return { ...r, [dluzszy ? 'dlugosc' : 'szerokosc']: nowa, ...(os === 'x' ? { osieSlupow: skala(r.osieSlupow), osieZeber: skala(r.osieZeber) } : { osiePodciagow: skala(r.osiePodciagow) }) };
}

/** Pola płyty w jednym przęśle podciągu. Gdy przęsła mają ich różnie, bierzemy pierwsze. */
export const polaMiedzySlupami = (r: Rzut): number => r.osieZeber.filter((x) => x < (r.osieSlupow[0] ?? wymiarHali(r, 'x')) - 1e-6).length + 1;

/** Zmieniona liczba linii rozstawia je w równych odstępach. Żebro stoi też na osi każdego słupa. */
export function ustawLiczbe(r: Rzut, co: Rodzaj, ile: number): Rzut {
  if (co === 'podciagi') return { ...r, osiePodciagow: rowneOsie(wymiarHali(r, 'z'), ile + 1).map(mm) };
  const L = wymiarHali(r, 'x');
  const [slupy, pola] = co === 'slupy' ? [rowneOsie(L, ile + 1).map(mm), polaMiedzySlupami(r)] : [r.osieSlupow, ile + 1];
  const granice = [0, ...slupy, L];

  return { ...r, osieSlupow: slupy, osieZeber: granice.slice(1).flatMap((b, i) => Array.from({ length: pola }, (_, k) => mm(granice[i]! + ((b - granice[i]!) * (k + 1)) / pola))).slice(0, -1) };
}

/** Wpisane przęsło przesuwa linię na swoim końcu, a ostatnie tę na początku. */
export function ustawPrzeslo(r: Rzut, co: Rodzaj, nr: number, v: number): Rzut {
  const lista = r[POLE[co]];
  const ostatnie = nr === lista.length;

  if (lista.length === 0) return ustawHale(r, osLinii(co), v);
  const granice = [0, ...lista, wymiarHali(r, osLinii(co))];

  return ostatnie ? przesunLinie(r, { co, nr: nr - 1 }, granice.at(-1)! - v, true) : przesunLinie(r, { co, nr }, granice[nr]! + v, true);
}

export const przeslaLinii = (r: Rzut, co: Rodzaj): { od: number; do: number }[] => {
  const s = siatkaRzutu(r);
  const osie = { slupy: s.podciag, podciagi: s.zebro, zebra: s.plyta }[co];

  return osie.slice(1).map((v, i) => ({ od: osie[i]!, do: v }));
};
