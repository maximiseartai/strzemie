/**
 * Stany graniczne nośności wzdłuż całej belki.
 *
 * Każda stacja jest liczona tą samą funkcją, która na żądanie zapisuje ślad (`sladSprawdzenia`), więc notka nie może się rozejść z wykresem.
 * W obwiedni największe M, V i T mogą pochodzić z różnych kombinacji. Łączymy je razem, co jest po bezpiecznej stronie.
 */
import type { Model, Sekcja } from '../model.ts';
import type { Analiza, Krok, Nosnosci, Obwiednia, Sprawdzenie, Tablica, Uwaga, Wytezenia } from '../wyniki.ts';
import {
  czyKonstrukcyjny, czySkreca, ilePretow, najmniejszeD, sladKonstrukcyjny, sprawdzeniaKonstrukcyjne, srednicaStrony,
  type IdWarunkuKonstrukcyjnego,
} from './konstrukcja.ts';
import { silaPrzyPodporach, type SilaPoprzeczna } from './przypodporze.ts';
import { nosnoscScinania, polaczeniePolki, type NosnoscScinania, type PolaczeniePolki } from './scinanie.ts';
import { nosnoscSkrecania, podzialPretow, type NosnoscSkrecania, type PodzialPretow } from './skrecanie.ts';
import {
  fcd, fywd, indeksNajwiekszego, ni, nieDotyczy, pl, przeciwna, sprawdzenie, stosunek, tex, wysokoscUzyteczna, type Strona,
} from './wspolne.ts';
import { poleZaPrzekrojem, zakotwieniaGrup } from './zakotwienie.ts';
import { warunekBeta } from './zakotwienie-podpory.ts';
import { nosnoscZginania, udzialZakotwienia, zakotwioneWMiejscu, type NosnoscZginania } from './zginanie.ts';

export { sprawdzeniaKonstrukcyjne } from './konstrukcja.ts';
export { nosnoscScinania, polaczeniePolki, type NosnoscScinania, type PolaczeniePolki, type SilyPrzekroju } from './scinanie.ts';
export {
  nosnoscSkrecania, podzialPretow, przekrojZastepczy,
  type NosnoscSkrecania, type PodzialPretow, type PrzekrojZastepczy, type SilyPasa,
} from './skrecanie.ts';
export { statusWytezenia, type Strona } from './wspolne.ts';
export {
  dlugoscZakotwienia, przyczepnoscPreta, warunkiGrup, zakotwieniaGrup, type DlugoscZakotwienia, type WarunkiZakotwienia,
} from './zakotwienie.ts';
export { nosnoscZginania, udzialZakotwienia, zakotwioneWMiejscu, type NosnoscZginania, type PostacWyczerpania } from './zginanie.ts';

export type RodzajNosnosci = 'zginanie' | 'scinanie' | 'skrecanie' | 'scinanieISkrecanie';
export type IdSprawdzeniaSgn = RodzajNosnosci | 'polkaISrodnik' | IdWarunkuKonstrukcyjnego;

export interface NosnosciWzdluz {
  nosnosci: Nosnosci;
  wytezenia: Pick<Wytezenia, RodzajNosnosci>;
  /** Obwiednia momentów przesunięta o a_l. */
  sgnPrzesunieta: Analiza['sgnPrzesunieta'];
  /** Siła poprzeczna porównywana z V_Rd, po redukcji przy podporach, kN. Różni się od obwiedni tylko blisko podpór. */
  VEdMiarodajne: Tablica;
  sprawdzenia: Sprawdzenie[];
  uwagi: Uwaga[];
}

const STRONY = ['dol', 'gora'] as const;

/** Wszystko, co wspólne dla stacji jednej belki. */
interface Belka {
  model: Model;
  lbd: number[];
  skreca: boolean;
  sila: SilaPoprzeczna;
  TEd: Tablica;
  obwiednia: Obwiednia;
  /** Momenty przesunięte o największe możliwe a_l. Wybierają stronę rozciąganą i ograniczają dobór kąta. */
  wstepne: Analiza['sgnPrzesunieta'];
  zginanie: (i: number, strona: Strona, slad?: Krok[]) => NosnoscZginania;
}

export function nosnosciWzdluz(model: Model, obwiednia: Obwiednia): NosnosciWzdluz {
  return policz(przygotuj(model, obwiednia)).wynik;
}

/** Kroki obliczeń jednego sprawdzenia w jego miejscu miarodajnym. Puste, gdy sprawdzenie nie dotyczy tej belki. */
export function sladSprawdzenia(model: Model, obwiednia: Obwiednia, id: IdSprawdzeniaSgn): Krok[] {
  if (czyKonstrukcyjny(id)) return sladKonstrukcyjny(model, obwiednia, id);
  const belka = przygotuj(model, obwiednia);
  const { wynik, scinania, przesuniete } = policz(belka);
  const slad: Krok[] = [];
  if (id === 'polkaISrodnik') {
    const n = najgorszaPolka(belka, scinania);
    if (n) polaczeniePolki(model, n.sily, slad);
    return slad;
  }
  const i = id === 'zginanie' ? miejsceZginania(belka, wynik.wytezenia.zginanie) : indeksNajwiekszego(wynik.wytezenia[id]);
  if (wynik.wytezenia[id][i] === 0) return slad;
  switch (id) {
    case 'zginanie':
      wykorzystanieZginania(belka, przesuniete, scinania[i]!, i, slad);
      break;
    case 'scinanie':
      wykorzystanieScinania(belka, scinanieW(belka, i, slad), i, slad);
      break;
    case 'skrecanie':
      wykorzystanieSkrecania(belka, nosnoscSkrecania(model, sekcjaW(model, i), scinania[i]!.cotTheta, slad), i, slad);
      break;
    case 'scinanieISkrecanie': {
      const n = scinanieW(belka, i, slad);
      wykorzystanieLaczne(belka, przesuniete, n, nosnoscSkrecania(model, sekcjaW(model, i), n.cotTheta, slad), i, slad);
      break;
    }
    default:
      id satisfies never;
  }
  return slad;
}

const sekcjaW = (model: Model, i: number): Sekcja => model.sekcje[model.sekcjaStacji[i]!]!;

function przygotuj(model: Model, obwiednia: Obwiednia): Belka {
  const lbd = zakotwieniaGrup(model);
  const d = model.sekcje.map((s) => najmniejszeD(model, s));
  const p = model.projekt.parametry;
  const cotMax = p.cotTheta ?? p.cotThetaMax;
  const alMax = model.sekcje.map((s, i) => (s.strzemiona ? (0.9 * d[i]! * cotMax) / 2 : d[i]!));
  const policzone = new Map<Sekcja, Partial<Record<Strona, NosnoscZginania>>>();
  return {
    model, lbd, obwiednia,
    skreca: czySkreca(obwiednia),
    sila: silaPrzyPodporach(model, obwiednia, d, warunekBeta(model, obwiednia)),
    TEd: model.x.map((_, i) => Math.max(Math.abs(obwiednia.Tmin[i]!), Math.abs(obwiednia.Tmax[i]!))),
    wstepne: przesun(model.x, obwiednia, (i) => alMax[model.sekcjaStacji[i]!]!),
    zginanie(i, strona, slad) {
      const sekcja = zakotwioneWMiejscu(model, sekcjaW(model, i), lbd, model.x[i]!);
      if (slad) return nosnoscZginania(model, sekcja, strona, slad);
      let zapamietane = policzone.get(sekcja);
      if (!zapamietane) policzone.set(sekcja, (zapamietane = {}));
      return (zapamietane[strona] ??= nosnoscZginania(model, sekcja, strona));
    },
  };
}

function policz(belka: Belka) {
  const { model, sila, TEd } = belka;
  const n = model.x.length;
  const tablica = () => new Float64Array(n);
  const nosnosci: Nosnosci = {
    MRdDol: tablica(), MRdGora: tablica(), VRdc: tablica(), VRds: tablica(), VRdmax: tablica(), VRd: tablica(),
    cotTheta: tablica(), TRdc: tablica(), TRdmax: tablica(), TRd: tablica(),
  };
  const wytezenia = { zginanie: tablica(), scinanie: tablica(), skrecanie: tablica(), scinanieISkrecanie: tablica() };
  const VEdMiarodajne = tablica();

  const scinania: NosnoscScinania[] = [];
  for (let i = 0; i < n; i++) scinania.push(scinanieW(belka, i));
  const przesuniete = przesun(model.x, belka.obwiednia, (i) => scinania[i]!.al);

  const skrecania = new Map<string, NosnoscSkrecania>();
  for (let i = 0; i < n; i++) {
    const v = scinania[i]!;
    const klucz = `${model.sekcjaStacji[i]}/${v.cotTheta}`;
    let t = skrecania.get(klucz);
    if (!t) skrecania.set(klucz, (t = nosnoscSkrecania(model, sekcjaW(model, i), v.cotTheta)));
    nosnosci.MRdDol[i] = belka.zginanie(i, 'dol').MRd;
    nosnosci.MRdGora[i] = belka.zginanie(i, 'gora').MRd;
    nosnosci.VRdc[i] = v.VRdc;
    nosnosci.VRds[i] = v.VRds;
    nosnosci.VRdmax[i] = v.VRdmax;
    nosnosci.VRd[i] = v.VRd;
    nosnosci.cotTheta[i] = v.cotTheta;
    nosnosci.TRdc[i] = t.TRdc;
    nosnosci.TRdmax[i] = t.TRdmax;
    nosnosci.TRd[i] = t.TRd;
    wytezenia.zginanie[i] = wykorzystanieZginania(belka, przesuniete, v, i).wytezenie;
    const s = wykorzystanieScinania(belka, v, i);
    wytezenia.scinanie[i] = s.wytezenie;
    VEdMiarodajne[i] = s.poRedukcji;
    if (belka.skreca) {
      wytezenia.skrecanie[i] = stosunek(TEd[i]!, t.TRd);
      wytezenia.scinanieISkrecanie[i] = wykorzystanieLaczne(belka, przesuniete, v, t, i).wytezenie;
    }
  }

  const sprawdzenia = [
    sprawdzZginanie(belka, wytezenia.zginanie, przesuniete, scinania),
    sprawdzScinanie(belka, wytezenia.scinanie, scinania, sila),
    ...sprawdzSkrecanie(belka, wytezenia, scinania, przesuniete),
  ];
  const polka = najgorszaPolka(belka, scinania);
  if (polka) sprawdzenia.push(sprawdzPolke(polka));
  sprawdzenia.push(...sprawdzeniaKonstrukcyjne(model, belka.obwiednia));

  const wynik: NosnosciWzdluz = {
    nosnosci, wytezenia, sgnPrzesunieta: przesuniete, VEdMiarodajne, sprawdzenia,
    uwagi: zbierzUwagi(belka, wytezenia, przesuniete, scinania, polka),
  };
  return { wynik, scinania, przesuniete };
}

/** Najbardziej niekorzystny moment w odległości a_l w obie strony, 9.2.1.3(2). Nie przekracza największego momentu na belce. */
function przesun(x: Tablica, { Mmin, Mmax }: Pick<Obwiednia, 'Mmin' | 'Mmax'>, al: (i: number) => number): Analiza['sgnPrzesunieta'] {
  const n = x.length;
  const wynik = { Mmin: Mmin.slice(), Mmax: Mmax.slice() };
  const pomiedzy = (t: Tablica, a: number, b: number, v: number) =>
    t[a]! + ((t[b]! - t[a]!) * (v - x[a]!)) / (x[b]! - x[a]!);
  for (let i = 0; i < n; i++) {
    const zasieg = al(i) / 1000;
    let min = Mmin[i]!;
    let max = Mmax[i]!;
    for (const krok of [-1, 1]) {
      const cel = x[i]! + krok * zasieg;
      let k = i + krok;
      for (; k >= 0 && k < n && (x[k]! - cel) * krok <= 0; k += krok) {
        min = Math.min(min, Mmin[k]!);
        max = Math.max(max, Mmax[k]!);
      }
      if (k >= 0 && k < n && x[k] !== x[k - krok]) {
        min = Math.min(min, pomiedzy(Mmin, k - krok, k, cel));
        max = Math.max(max, pomiedzy(Mmax, k - krok, k, cel));
      }
    }
    wynik.Mmin[i] = min;
    wynik.Mmax[i] = max;
  }
  return wynik;
}

// --- Jedna stacja ---

/** Nośność na ścinanie. Stroną rozciąganą jest ta, po której przesunięty moment jest większy. */
function scinanieW({ model, sila, TEd, skreca, lbd, wstepne, zginanie }: Belka, i: number, slad?: Krok[]): NosnoscScinania {
  const sekcja = sekcjaW(model, i);
  const strona: Strona = wstepne.Mmax[i]! >= -wstepne.Mmin[i]! ? 'dol' : 'gora';
  const d = wysokoscUzyteczna(model, sekcja, strona);
  return nosnoscScinania(model, sekcja, {
    VEd: sila.wOdleglosciD[i]!,
    MEd: strona === 'dol' ? Math.max(0, wstepne.Mmax[i]!) : wstepne.Mmin[i]!,
    TEd: skreca ? TEd[i]! : 0,
    Asl: poleZaPrzekrojem(model, sekcja, strona, lbd, d, model.x[i]!),
    ...(skreca ? { MRd: zginanie(i, strona).MRd } : {}),
  }, slad);
}

function wykorzystanieZginania(belka: Belka, { Mmin, Mmax }: Analiza['sgnPrzesunieta'], v: NosnoscScinania, i: number, slad?: Krok[]) {
  const strony = STRONY.map((strona) => {
    const MEd = Math.max(0, strona === 'dol' ? Mmax[i]! : -Mmin[i]!);
    return { strona, MEd, wytezenie: stosunek(MEd, belka.zginanie(i, strona).MRd) };
  });
  const n = strony[0]!.wytezenie >= strony[1]!.wytezenie ? strony[0]! : strony[1]!;
  if (slad) {
    slad.push({
      symbol: 'M_{Ed}', punkt: '9.2.1.3(2)', jednostka: 'kNm', wynik: n.MEd,
      opis: `Największy moment z odcinka ${pl(v.al)} mm w obie strony od przekroju, bo ukośna rysa przenosi rozciąganie o a_l.`,
      wzor: String.raw`M_{Ed} = \max_{|x' - x| \le a_l} |M(x')|`, podstawienie: tex(n.MEd, 2),
    });
    const { MRd } = belka.zginanie(i, n.strona, slad);
    slad.push({
      symbol: String.raw`\frac{M_{Ed}}{M_{Rd}}`, punkt: '6.1', jednostka: '', wynik: n.wytezenie,
      opis: 'Wykorzystanie nośności na zginanie. Wartość 1 oznacza wyczerpanie.',
      wzor: String.raw`\frac{M_{Ed}}{M_{Rd}} \le 1`, podstawienie: String.raw`\frac{${tex(n.MEd, 2)}}{${tex(MRd, 2)}}`,
    });
  }
  return n;
}

interface WykorzystanieScinania {
  /** Para, która decyduje: siła i nośność, kN. */
  VEd: number;
  VRd: number;
  decyduje: 'nosnosc' | 'zmiazdzenie';
  wytezenie: number;
  /** Siła porównywana z V_Rd, kN. */
  poRedukcji: number;
  /** Wykorzystanie samych strzemion przez ścinanie. */
  strzemion: number;
}

function wykorzystanieScinania({ model, sila }: Belka, v: NosnoscScinania, i: number, slad?: Krok[]): WykorzystanieScinania {
  const { strzemiona: s } = sekcjaW(model, i);
  const pelna = sila.pelna[i]!;
  let VEd = sila.wOdleglosciD[i]!;
  let VRd = v.VRd;
  let strzemion = stosunek(VEd, v.VRds);
  // Redukcję β wolno zastosować, a nie trzeba: ze strzemionami wchodzi za nią dodatkowy warunek (6.19).
  const VBeta = sila.zBeta[i]!;
  if (VBeta < VEd) {
    const VRds619 = s ? ((s.Asw / s.rozstaw) * sila.odcinekBeta[i]! * fywd(model)) / 1e3 : 0;
    const VRdBeta = Math.max(v.VRdc, Math.min(v.VRds, v.VRdmax, VRds619));
    strzemion = Math.min(strzemion, stosunek(VBeta, Math.min(v.VRds, VRds619)));
    if (stosunek(VBeta, VRdBeta) < stosunek(VEd, VRd)) {
      slad?.push({
        symbol: 'V_{Ed,red}', punkt: '6.2.2(6), 6.2.3(8)', jednostka: 'kN', wynik: VBeta,
        opis: `Siła skupiona blisko podpory schodzi do niej częściowo wprost przez beton, więc ścinanie z ${pl(VEd, 1)} kN maleje. Dotyczy to siły przyłożonej od góry.`,
        wzor: String.raw`V_{Ed,red} = V_{Ed} - \sum (1 - \frac{a_v}{2 \cdot d}) \cdot V_{P}`,
        podstawienie: `${tex(VEd, 2)} - ${tex(VEd - VBeta, 2)}`,
      });
      if (s) {
        slad?.push({
          symbol: 'V_{Rd,s,av}', punkt: '6.2.3(8) (6.19)', jednostka: 'kN', wynik: VRds619,
          opis: 'Strzemiona między siłą a podporą, na środkowych trzech czwartych tego odcinka, muszą przenieść zmniejszoną siłę.',
          wzor: String.raw`V_{Rd,s,av} = \frac{A_{sw}}{s} \cdot 0{,}75 \cdot a_v \cdot f_{ywd}`,
          podstawienie: String.raw`\frac{${tex(s.Asw, 2)}}{${tex(s.rozstaw)}} \cdot ${tex(sila.odcinekBeta[i]!)} \cdot ${tex(fywd(model))} \cdot 10^{-3}`,
        });
      }
      VEd = VBeta;
      VRd = VRdBeta;
    }
  }
  const poRedukcji = VEd;
  const wytezenie = stosunek(VEd, VRd);
  const zmiazdzenie = stosunek(pelna, v.VRdmax);
  const decyduje = zmiazdzenie > wytezenie ? 'zmiazdzenie' : 'nosnosc';
  if (decyduje === 'zmiazdzenie') {
    VEd = pelna;
    VRd = v.VRdmax;
  }
  const wynik = { VEd, VRd, decyduje, wytezenie: Math.max(wytezenie, zmiazdzenie), poRedukcji, strzemion } as const;
  slad?.push({
    symbol: String.raw`\frac{V_{Ed}}{V_{Rd}}`, punkt: decyduje === 'zmiazdzenie' ? '6.2.1(8)' : '6.2.1(8), 6.2.3(3)', jednostka: '', wynik: wynik.wytezenie,
    opis: decyduje === 'zmiazdzenie'
      ? 'Wykorzystanie betonu na zmiażdżenie, dla pełnej siły w licu podpory.'
      : 'Wykorzystanie nośności na ścinanie. Bliżej podpory niż d bierze się siłę z odległości d od jej lica.',
    wzor: String.raw`\frac{V_{Ed}}{V_{Rd}} \le 1`, podstawienie: String.raw`\frac{${tex(VEd, 2)}}{${tex(VRd, 2)}}`,
  });
  return wynik;
}

function wykorzystanieSkrecania({ TEd }: Belka, { TRd }: NosnoscSkrecania, i: number, slad?: Krok[]): void {
  slad?.push({
    symbol: String.raw`\frac{T_{Ed}}{T_{Rd}}`, punkt: '6.3.2', jednostka: '', wynik: stosunek(TEd[i]!, TRd),
    opis: 'Wykorzystanie nośności na samo skręcanie. Wartość 1 oznacza wyczerpanie.',
    wzor: String.raw`\frac{T_{Ed}}{T_{Rd}} \le 1`, podstawienie: String.raw`\frac{${tex(TEd[i]!, 3)}}{${tex(TRd, 3)}}`,
  });
}

interface WykorzystanieLaczne {
  wytezenie: number;
  decyduje: 'rysa' | 'beton' | 'strzemiona' | 'prety';
  /** Pas, w którym prętów zostaje najmniej. */
  pas: Strona;
  podzial: PodzialPretow;
}

/**
 * Ścinanie ze skręcaniem, a w prętach podłużnych także ze zginaniem. Każde ogniwo sumuje swoje wykorzystania,
 * a zbrojenie obliczeniowe jest zbędne, gdy beton nie zarysuje się ukośnie (6.31).
 */
function wykorzystanieLaczne(
  belka: Belka, { Mmin, Mmax }: Analiza['sgnPrzesunieta'], v: NosnoscScinania, t: NosnoscSkrecania, i: number, slad?: Krok[],
): WykorzystanieLaczne {
  const { model, sila, obwiednia } = belka;
  const TEd = belka.TEd[i]!;
  const V = wykorzystanieScinania(belka, v, i);
  const pelna = sila.pelna[i]!;
  const bezRysy = Math.min(sila.wOdleglosciD[i]!, sila.zBeta[i]!);

  const rysa = stosunek(TEd, t.TRdc) + stosunek(bezRysy, v.VRdc);
  const beton = stosunek(TEd, t.TRdmax) + stosunek(pelna, v.VRdmax);
  const strzemiona = stosunek(TEd, t.TRdsStrzemiona) + V.strzemion;
  const sekcja = zakotwioneWMiejscu(model, sekcjaW(model, i), belka.lbd, model.x[i]!);
  const pasy = STRONY.map((pas) => {
    const [MEd, MPrzesuniety] = pas === 'dol' ? [obwiednia.Mmax[i]!, Mmax[i]!] : [-obwiednia.Mmin[i]!, -Mmin[i]!];
    const sily = {
      MEd, MPrzesuniety, MRd: belka.zginanie(i, pas).MRd,
      zSciskania: MPrzesuniety < 0 ? belka.zginanie(i, przeciwna(pas)).z : 0, TEd, cotTheta: v.cotTheta,
    };
    const podzial = podzialPretow(model, sekcja, pas, sily);
    return { pas, sily, podzial, wytezenie: stosunek(podzial.calkowite - podzial.wolne, podzial.calkowite) };
  });
  const prety = pasy[0]!.wytezenie >= pasy[1]!.wytezenie ? pasy[0]! : pasy[1]!;

  const kratownica = Math.max(beton, strzemiona, prety.wytezenie);
  const wytezenie = Math.min(rysa, kratownica);
  const decyduje = rysa <= kratownica ? 'rysa' : kratownica === beton ? 'beton' : kratownica === strzemiona ? 'strzemiona' : 'prety';

  if (slad) {
    const suma = (T: number, TRd: number, Vsk: string, wynik: number, k: Omit<Krok, 'podstawienie' | 'wynik' | 'jednostka'>) =>
      slad.push({ ...k, jednostka: '', wynik, podstawienie: String.raw`\frac{${tex(T, 3)}}{${tex(TRd, 3)}} + ${Vsk}` });
    if (t.TRdc > 0 && v.VRdc > 0) {
      suma(TEd, t.TRdc, String.raw`\frac{${tex(bezRysy, 2)}}{${tex(v.VRdc, 2)}}`, rysa, {
        symbol: String.raw`\eta_{rysa}`, punkt: '6.3.2(5) (6.31)',
        opis: 'Do wartości 1 beton nie rysuje się ukośnie i wystarcza zbrojenie minimalne. Powyżej 1 całość przejmuje kratownica.',
        wzor: String.raw`\frac{T_{Ed}}{T_{Rd,c}} + \frac{V_{Ed}}{V_{Rd,c}} \le 1`,
      });
      suma(TEd, t.TRdmax, String.raw`\frac{${tex(pelna, 2)}}{${tex(v.VRdmax, 2)}}`, beton, {
        symbol: String.raw`\eta_{beton}`, punkt: '6.3.2(4) (6.29)',
        opis: 'Ścinanie i skręcanie ściskają te same krzyżulce, więc ich wykorzystania się dodają.',
        wzor: String.raw`\frac{T_{Ed}}{T_{Rd,max}} + \frac{V_{Ed}}{V_{Rd,max}} \le 1`,
      });
    }
    if (t.TRdsStrzemiona > 0 && v.VRds > 0) {
      suma(TEd, t.TRdsStrzemiona, tex(V.strzemion, 4), strzemiona, {
        symbol: String.raw`\eta_{strzemiona}`, punkt: '6.3.2(2)',
        opis: 'Zewnętrzne ramię strzemienia pracuje na skręcanie i na swoją część ścinania, więc te wykorzystania też się dodają.',
        wzor: String.raw`\frac{T_{Ed}}{T_{Rd,s,w}} + \frac{V_{Ed}}{V_{Rd,s}} \le 1`,
      });
    }
    podzialPretow(model, sekcja, prety.pas, prety.sily, slad);
    if (prety.podzial.calkowite > 0) {
      slad.push({
        symbol: String.raw`\eta_{prety}`, punkt: '6.3.2(3)', jednostka: '', wynik: prety.wytezenie,
        opis: 'Jaka część prętów tego pasa jest zajęta przez zginanie, ścinanie i skręcanie razem.',
        wzor: String.raw`\frac{A_{sl} - A_{sl,wolne}}{A_{sl}} \le 1`,
        podstawienie: String.raw`\frac{${tex(prety.podzial.calkowite)} - (${tex(prety.podzial.wolne)})}{${tex(prety.podzial.calkowite)}}`,
      });
    }
    slad.push({
      symbol: String.raw`\eta_{V+T}`, punkt: '6.3.2', jednostka: '', wynik: wytezenie,
      opis: 'Wykorzystanie przy wszystkich siłach razem: najsłabsze ogniwo kratownicy albo beton niezarysowany, jeśli wystarcza.',
      wzor: String.raw`\eta_{V+T} = \min(\eta_{rysa}; \max(\eta_{beton}; \eta_{strzemiona}; \eta_{prety}))`,
      podstawienie: [rysa, beton, strzemiona, prety.wytezenie].every(Number.isFinite)
        ? String.raw`\min(${tex(rysa, 3)}; \max(${tex(beton, 3)}; ${tex(strzemiona, 3)}; ${tex(prety.wytezenie, 3)}))` : tex(wytezenie, 3),
    });
  }
  return { wytezenie, decyduje, pas: prety.pas, podzial: prety.podzial };
}

// --- Sprawdzenia dla użytkownika ---

const wDol10 = (mm: number): number => Math.floor(mm / 10) * 10;
const NAZWA: Record<Strona, string> = { dol: 'dolne', gora: 'górne' };
const wMiejscu = (model: Model, i: number): string => `x = ${pl(model.x[i]!, 2)} m`;
/** Przesunięty wykres ma płaski wierzchołek. Pokazujemy na nim miejsce, w którym moment naprawdę jest największy. */
const miejsceZginania = ({ obwiednia: { Mmin, Mmax } }: Belka, wytezenia: Tablica): number =>
  indeksNajwiekszego(wytezenia, (i) => Math.max(Mmax[i]!, -Mmin[i]!));
const zapas = (wytezenie: number): string => `Zapas ${pl((1 - wytezenie) * 100)}%.`;

function sprawdzZginanie(belka: Belka, wytezenia: Tablica, przesuniete: Analiza['sgnPrzesunieta'], scinania: NosnoscScinania[]): Sprawdzenie {
  const { model } = belka;
  const i = miejsceZginania(belka, wytezenia);
  const opis = { id: 'zginanie', nazwa: 'Zginanie', grupa: 'nosnosc', punkt: '6.1', warunek: 'max', jednostka: 'kNm' } as const;
  if (wytezenia[i] === 0) return nieDotyczy({ ...opis, opis: 'Brak zginania.' });
  const { strona, MEd, wytezenie } = wykorzystanieZginania(belka, przesuniete, scinania[i]!, i);
  const n = belka.zginanie(i, strona);
  return sprawdzenie({
    ...opis, wartosc: MEd, granica: n.MRd, x: model.x[i]!,
    opis: {
      dobrze: `Pręty ${NAZWA[strona]} przenoszą moment w ${wMiejscu(model, i)}. ${zapas(wytezenie)}`,
      zle: radaNaZginanie(belka, przesuniete, n, strona, MEd, i),
    },
  });
}

/** O ile przedłużyć pręty, które w tym miejscu nie są zakotwione, żeby moment się zmieścił. null = przedłużenie nie wystarczy. */
function brakujacaDlugosc(
  { model, lbd }: Belka, { Mmin, Mmax }: Analiza['sgnPrzesunieta'], strona: Strona, MEd: number, i: number,
): { mm: number; doKoncaBelki: boolean } | null {
  const { zbrojenie: { prety: grupy }, belka: { dlugosc } } = model.projekt;
  const x = model.x[i]!;
  const zaKrotkie = grupy.flatMap((g, k) => (g.polozenie === strona && udzialZakotwienia(g, dlugosc, lbd[k]!, x) < 1 ? [k] : []));
  if (zaKrotkie.length === 0) return null;
  const sekcja = sekcjaW(model, i);
  const pozostale = sekcja.prety.filter((p) => !zaKrotkie.includes(p.indeksGrupy));
  const bez = nosnoscZginania(model, { ...sekcja, prety: pozostale }, strona).MRd;
  const z = nosnoscZginania(model, { ...sekcja, prety: [...pozostale, ...zaKrotkie.flatMap((k) => model.prety[k]!)] }, strona).MRd;
  if (z < MEd) return null;

  let mm = 0;
  let doKoncaBelki = false;
  for (const k of zaKrotkie) {
    const { odX, doX } = grupy[k]!;
    const lewy = x - odX < doX - x;
    const doKonca = (xj: number) => (lewy ? xj - odX : doX - xj) * 1000;
    let brak = 0;
    // W obie strony od miejsca miarodajnego, dopóki pręt jest potrzebny i niezakotwiony.
    for (const krok of [-1, 1]) {
      for (let j = i; j >= 0 && j < model.x.length; j += krok) {
        const udzial = ((strona === 'dol' ? Mmax[j]! : -Mmin[j]!) - bez) / (z - bez);
        if (udzial <= 0 || doKonca(model.x[j]!) >= lbd[k]!) break;
        brak = Math.max(brak, Math.min(1, udzial) * lbd[k]! - doKonca(model.x[j]!));
      }
    }
    mm = Math.max(mm, brak);
    doKoncaBelki ||= brak >= (lewy ? odX : dlugosc - doX) * 1000;
  }
  return { mm, doKoncaBelki };
}

function radaNaZginanie(belka: Belka, przesuniete: Analiza['sgnPrzesunieta'], n: NosnoscZginania, strona: Strona, MEd: number, i: number): string {
  const { model } = belka;
  const wx = wMiejscu(model, i);
  const srednica = srednicaStrony(model, strona);
  const sekcja = sekcjaW(model, i);
  const f = model.stal.fyk / model.projekt.parametry.gammaS;
  const przedluzenie = brakujacaDlugosc(belka, przesuniete, strona, MEd, i);
  if (przedluzenie) {
    return `W ${wx} pręty ${NAZWA[strona]} kończą się za wcześnie albo nie są jeszcze zakotwione. ${przedluzenie.doKoncaBelki
      ? 'Doprowadź je do końca belki' : `Przedłuż je o co najmniej ${pl(Math.ceil(przedluzenie.mm / 10) * 10)} mm`}.`;
  }
  if (n.d === 0) {
    const d = model.geometria.h - model.projekt.zbrojenie.otulina - 20;
    return `W ${wx} brakuje prętów po stronie rozciąganej. Dodaj pręty ${NAZWA[strona]}, około ${ilePretow((MEd * 1e6) / (0.8 * d * f), srednica)}.`;
  }
  const pelna = nosnoscZginania(model, sekcja, strona);
  // Przyrost nośności na jednostkę pola maleje ze zbrojeniem, stąd ramię od osi obojętnej, a nie od wypadkowej.
  const ramie = pelna.d - pelna.x * Math.max(1, MEd / pelna.MRd);
  const brakuje = ((MEd - pelna.MRd) * 1e6) / (f * ramie);
  if (n.postac === 'przezbrojony' || ramie < 0.4 * pelna.d) {
    return `W ${wx} miażdży się beton, zanim zadziała cała stal, więc samo dokładanie prętów nie pomoże. Zwiększ wysokość lub szerokość przekroju albo klasę betonu.`;
  }
  return `Dodaj w ${wx} pręty ${NAZWA[strona]}: brakuje około ${pl(brakuje / 100, 1)} cm², czyli ${ilePretow(brakuje, srednica)}. Możesz też zwiększyć wysokość belki.`;
}

/** Największy rozstaw istniejących strzemion, który przeniesie siłę, mm. null = nie wytrzyma już beton. */
function potrzebnyRozstaw(model: Model, d: number, Asw: number, VEd: number): number | null {
  const { cotTheta, cotThetaMin, cotThetaMax } = model.projekt.parametry;
  const z = 0.9 * d;
  const nacisk = (2 * VEd * 1e3) / (model.geometria.bw * z * ni(model) * fcd(model));
  const cot = cotTheta ?? Math.min(cotThetaMax, Math.max(cotThetaMin, 1 / Math.tan(0.5 * Math.asin(Math.min(1, nacisk)))));
  return nacisk * (cot + 1 / cot) > 2 + 1e-9 ? null : (Asw * z * fywd(model) * cot) / (VEd * 1e3);
}

function sprawdzScinanie(belka: Belka, wytezenia: Tablica, scinania: NosnoscScinania[], sila: SilaPoprzeczna): Sprawdzenie {
  const { model } = belka;
  const i = indeksNajwiekszego(wytezenia);
  const v = scinania[i]!;
  const { strzemiona: s } = sekcjaW(model, i);
  const opis = { id: 'scinanie', nazwa: 'Ścinanie', grupa: 'nosnosc', warunek: 'max', jednostka: 'kN' } as const;
  if (wytezenia[i] === 0) return nieDotyczy({ ...opis, punkt: '6.2.3 (6.8)', opis: 'Brak ścinania.' });
  const { VEd, VRd, decyduje, wytezenie } = wykorzystanieScinania(belka, v, i);
  const wx = wMiejscu(model, i);

  const rada = (): string => {
    if (v.d === 0) return `W ${wx} brakuje prętów podłużnych po stronie rozciąganej, a bez nich strzemiona nie mają się o co oprzeć. Dodaj pręty ${NAZWA[v.strona]}.`;
    const Asw = s?.Asw ?? 2 * Math.PI * 4 ** 2;
    const rozstaw = potrzebnyRozstaw(model, v.d, Asw, sila.wOdleglosciD[i]!);
    if (decyduje === 'zmiazdzenie' || rozstaw === null) {
      return `W ${wx} miażdży się beton, więc gęstsze strzemiona nie pomogą. Zwiększ szerokość lub wysokość środnika albo klasę betonu.`;
    }
    const co = pl(Math.max(10, wDol10(rozstaw)));
    if (!s) return `Beton sam nie przeniesie tej siły. Dodaj w ${wx} strzemiona dwuramienne fi 8 co najwyżej co ${co} mm.`;
    return `Zagęść strzemiona w ${wx} do najwyżej ${co} mm${rozstaw < 80 ? ' albo użyj grubszych lub z większą liczbą ramion' : ''}.`;
  };
  const punkt = decyduje === 'zmiazdzenie' ? (s ? '6.2.3 (6.9)' : '6.2.2 (6.5)') : v.VRd === v.VRdc ? '6.2.2 (6.2)' : v.VRds < v.VRdmax ? '6.2.3 (6.8)' : '6.2.3 (6.9)';
  return sprawdzenie({
    ...opis, punkt, wartosc: VEd, granica: VRd, x: model.x[i]!,
    opis: { dobrze: `${s ? 'Strzemiona i beton przenoszą' : 'Sam beton przenosi'} siłę poprzeczną w ${wx}. ${zapas(wytezenie)}`, zle: rada() },
  });
}

function sprawdzSkrecanie(
  belka: Belka, wytezenia: NosnosciWzdluz['wytezenia'], scinania: NosnoscScinania[], przesuniete: Analiza['sgnPrzesunieta'],
): Sprawdzenie[] {
  const { model, TEd } = belka;
  const samo = { id: 'skrecanie', nazwa: 'Skręcanie', grupa: 'nosnosc', punkt: '6.3.2', warunek: 'max', jednostka: 'kNm' } as const;
  const razem = { id: 'scinanieISkrecanie', nazwa: 'Ścinanie ze skręcaniem', grupa: 'nosnosc', punkt: '6.3.2(4) (6.29)', warunek: 'max', jednostka: '' } as const;
  if (!belka.skreca) return [samo, razem].map((o) => nieDotyczy({ ...o, opis: 'Brak skręcania.' }));

  const PRZEKROJ_ZA_MALY = 'miażdży się beton, więc gęstsze strzemiona nie pomogą. Zwiększ szerokość lub wysokość środnika albo klasę betonu';
  const i = indeksNajwiekszego(wytezenia.skrecanie);
  const t = nosnoscSkrecania(model, sekcjaW(model, i), scinania[i]!.cotTheta);
  const s = sekcjaW(model, i).strzemiona;
  const ogniwo = Math.min(t.TRdmax, t.TRdsStrzemiona, t.TRdsPodluzne);
  const radaT = t.Ak === 0 ? `Środnik jest za wąski, żeby opierać się skręcaniu. Zwiększ jego szerokość.`
    : t.TRdmax < TEd[i]! ? `W ${wMiejscu(model, i)} ${PRZEKROJ_ZA_MALY}.`
      : !s ? `Beton sam nie przeniesie skręcania. Dodaj w ${wMiejscu(model, i)} zamknięte strzemiona, także pręty w każdym narożu.`
        : ogniwo === t.TRdsStrzemiona ? `Zagęść strzemiona w ${wMiejscu(model, i)} do najwyżej ${pl(Math.max(10, wDol10((s.rozstaw * t.TRdsStrzemiona) / TEd[i]!)))} mm.`
          : `W ${wMiejscu(model, i)} brakuje prętów podłużnych na obwodzie. Dodaj pręty w słabszym pasie albo po bokach.`;

  const j = indeksNajwiekszego(wytezenia.scinanieISkrecanie);
  const v = scinania[j]!;
  const sj = sekcjaW(model, j).strzemiona;
  const l = wykorzystanieLaczne(belka, przesuniete, v, nosnoscSkrecania(model, sekcjaW(model, j), v.cotTheta), j);
  const wx = wMiejscu(model, j);
  const radaVT = !sj ? `Beton sam nie przeniesie ścinania razem ze skręcaniem. Dodaj w ${wx} zamknięte strzemiona i pręty w narożach.`
    : l.decyduje === 'beton' ? `W ${wx} ${PRZEKROJ_ZA_MALY}.`
      : l.decyduje === 'prety' ? `W ${wx} pręty ${NAZWA[l.pas]} nie wystarczą na zginanie i skręcanie razem. Brakuje ${pl(-l.podzial.wolne / 100, 1)} cm², czyli ${ilePretow(-l.podzial.wolne, srednicaStrony(model, l.pas))}.`
        : `Zagęść strzemiona w ${wx} do najwyżej ${pl(Math.max(10, wDol10(sj.rozstaw / l.wytezenie)))} mm.`;
  const OGNIWO = { rysa: 'beton nie rysuje się ukośnie', beton: 'krzyżulce betonowe', strzemiona: 'strzemiona', prety: `pręty ${NAZWA[l.pas]}` };
  return [
    sprawdzenie({
      ...samo, wartosc: TEd[i]!, granica: t.TRd, x: model.x[i]!,
      opis: { dobrze: `Przekrój przenosi moment skręcający w ${wMiejscu(model, i)}. ${zapas(wytezenia.skrecanie[i]!)}`, zle: radaT },
    }),
    sprawdzenie({
      ...razem, punkt: l.decyduje === 'rysa' ? '6.3.2(5) (6.31)' : l.decyduje === 'beton' ? '6.3.2(4) (6.29)' : l.decyduje === 'prety' ? '6.3.2(3) (6.28)' : '6.3.2(2)',
      wartosc: l.wytezenie, granica: 1, x: model.x[j]!,
      opis: { dobrze: `Belka przenosi ścinanie, skręcanie i zginanie razem. Najbliżej granicy: ${OGNIWO[l.decyduje]}. ${zapas(l.wytezenie)}`, zle: radaVT },
    }),
  ];
}

interface NajgorszaPolka {
  i: number;
  x: number;
  sily: { VEd: number; z: number };
  wynik: PolaczeniePolki;
}

/** Miejsce, w którym ściskana półka jest najmocniej ścinana na styku ze środnikiem. */
function najgorszaPolka({ model, sila, wstepne }: Belka, scinania: NosnoscScinania[]): NajgorszaPolka | null {
  const p = model.projekt.przekroj;
  if (p.ksztalt !== 'teowy') return null;
  const rozciagana = przeciwna(p.polka);
  let najgorsza: { i: number; VEd: number; z: number } | null = null;
  scinania.forEach((v, i) => {
    const M = v.strona === 'dol' ? wstepne.Mmax[i]! : -wstepne.Mmin[i]!;
    if (v.strona !== rozciagana || v.d === 0 || M <= 0) return;
    const [VEd, z] = [sila.wOdleglosciD[i]!, 0.9 * v.d];
    if (!najgorsza || VEd / z > najgorsza.VEd / najgorsza.z) najgorsza = { i, VEd, z };
  });
  // Przypisanie w domknięciu ukrywa typ przed kompilatorem.
  const n = najgorsza as { i: number; VEd: number; z: number } | null;
  const wynik = n && polaczeniePolki(model, n);
  return wynik && { i: n.i, x: model.x[n.i]!, sily: { VEd: n.VEd, z: n.z }, wynik };
}

const zbrojeniePolki = ({ AsfNaS }: PolaczeniePolki): string => `${pl(AsfNaS * 10, 2)} cm² na każdy metr belki`;

function sprawdzPolke({ x, wynik }: NajgorszaPolka): Sprawdzenie {
  return sprawdzenie({
    id: 'polkaISrodnik', nazwa: 'Połączenie półki ze środnikiem', grupa: 'nosnosc', punkt: '6.2.4 (6.22)', warunek: 'max', jednostka: 'MPa',
    wartosc: wynik.vEd, granica: wynik.vRdmax, x,
    opis: {
      dobrze: wynik.AsfNaS > 0
        ? `Półka utrzyma się przy środniku, jeśli dostanie pręty poprzeczne: ${zbrojeniePolki(wynik)}.`
        : 'Półka trzyma się środnika bez dodatkowych prętów poprzecznych.',
      zle: 'Beton między półką a środnikiem się miażdży. Zwiększ grubość półki, wysokość belki albo klasę betonu.',
    },
  });
}

function zbierzUwagi(
  belka: Belka, wytezenia: NosnosciWzdluz['wytezenia'], przesuniete: Analiza['sgnPrzesunieta'], scinania: NosnoscScinania[], polka: NajgorszaPolka | null,
): Uwaga[] {
  const { model, sila } = belka;
  const { projekt } = model;
  const p = projekt.parametry;
  const uwagi: Uwaga[] = [];

  const wysoka = scinania.findIndex((v, i) => v.d > 600 && sekcjaW(model, i).strzemiona === null && sila.wOdleglosciD[i]! > 0);
  if (wysoka >= 0) {
    uwagi.push({
      poziom: 'ostrzezenie', pole: 'zbrojenie.strzemiona',
      tresc: `Belka bez strzemion ma wysokość użyteczną ${pl(scinania[wysoka]!.d)} mm. W badaniach belki wyższe niż 600 mm niszczyły się średnio przy około 85% nośności na ścinanie z normy, więc wynik może być zbyt optymistyczny. Dodaj strzemiona.`,
    });
  }

  const i = miejsceZginania(belka, wytezenia.zginanie);
  if (wytezenia.zginanie[i]! > 0) {
    const { strona } = wykorzystanieZginania(belka, przesuniete, scinania[i]!, i);
    if (belka.zginanie(i, strona).postac === 'przezbrojony') {
      uwagi.push({
        poziom: 'ostrzezenie', pole: 'przekroj',
        tresc: `W ${wMiejscu(model, i)} przekrój jest przezbrojony: beton zmiażdży się, zanim pręty zaczną płynąć, czyli bez ostrzeżenia. Zwiększ przekrój albo klasę betonu.`,
      });
    }
  }

  if (belka.skreca && projekt.przekroj.ksztalt === 'teowy') {
    uwagi.push({
      poziom: 'informacja', pole: 'przekroj',
      tresc: 'Skręcanie liczymy na samym środniku, jako prostokącie. Półki trochę by pomogły, więc wynik jest po bezpiecznej stronie.',
    });
  }
  if (polka && polka.wynik.AsfNaS > 0) {
    uwagi.push({
      poziom: 'ostrzezenie', pole: 'przekroj',
      tresc: `Półka potrzebuje prętów poprzecznych: ${zbrojeniePolki(polka.wynik)}. Program nie ma pola na to zbrojenie, więc dopilnuj go na rysunku.`,
    });
  }
  if (p.cotTheta !== null && (p.cotTheta < p.cotThetaMin || p.cotTheta > p.cotThetaMax)) {
    uwagi.push({
      poziom: 'ostrzezenie', pole: 'parametry.cotTheta',
      tresc: `Narzucony cot θ = ${pl(p.cotTheta, 2)} leży poza granicami ${pl(p.cotThetaMin, 2)} do ${pl(p.cotThetaMax, 2)} z załącznika krajowego.`,
    });
  }
  return uwagi;
}
