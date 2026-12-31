import { ostatni, wymagane } from '@strzemie/silnik/wspolne';
import { bezResztek, najwiekszyModul } from '@strzemie/uklady';
import { ukladRownan } from './lancuch.ts';

export type Wezelek = readonly [pion: number, poziom: number];

export interface TarczaUkladu {
  nazwa: string;
  obrys: readonly Wezelek[];
  otwarta?: true;
}

export type RodzajPodporyTarczy = 'przegub' | 'pretPionowy' | 'pretPoziomy';

export interface PodporaTarczy {
  punkt: Wezelek;
  rodzaj: RodzajPodporyTarczy;
}

export interface SchematTarcz {
  odstepyPoziomoM: readonly number[];
  odstepyPionowoM: readonly number[];
  tarcze: readonly TarczaUkladu[];
  prety: readonly (readonly [Wezelek, Wezelek])[];
  podpory: readonly PodporaTarczy[];
}

export type ObciazenieTarczy =
  | { rodzaj: 'sila'; tarcza: number; xM: number; yM: number; PkN: number; katStopnie: number }
  | { rodzaj: 'moment'; tarcza: number; xM: number; yM: number; MkNm: number }
  | { rodzaj: 'ciagle'; tarcza: number; xM: number; yM: number; dlugoscM: number; kierunek: 'poziomo' | 'pionowo'; qKNm: number };

export interface PunktSchematu {
  nazwa: string;
  xM: number;
  yM: number;
  klucz: string;
}

export interface SilaNaTarcze {
  punkt: PunktSchematu;
  poziomoKN: number;
  pionowoKN: number;
}

export interface SilaPretaTarcz {
  od: PunktSchematu;
  do: PunktSchematu;
  silaKN: number;
}

export interface ReakcjaPodpory {
  punkt: PunktSchematu;
  rodzaj: RodzajPodporyTarczy;
  poziomoKN: number;
  pionowoKN: number;
}

export type StanUkladuTarcz = 'wyznaczalny' | 'chwiejny' | 'przesztywniony';

export interface LiczbaWiezi {
  tarcz: number;
  wezlow: number;
  prety: number;
  przeguby: number;
  podpory: number;
  wiezi: number;
  stopniSwobody: number;
}

export interface RozwiazanieTarcz {
  punkty: PunktSchematu[];
  liczba: LiczbaWiezi;
  stan: StanUkladuTarcz;
  sily: { naTarcze: SilaNaTarcze[][]; prety: SilaPretaTarcz[]; reakcje: ReakcjaPodpory[] } | null;
}

const NA_RADIANY = Math.PI / 180;

const LITERY = 'ABCDEFGHIJKLMNPRSTUWZ';

const kluczWezelka = ([pion, poziom]: Wezelek): string => `${pion}:${poziom}`;

export const linie = (odstepyM: readonly number[]): number[] => {
  const wynik = [0];
  let razem = 0;

  for (const o of odstepyM) {
    razem += o;
    wynik.push(razem);
  }

  return wynik;
};

const wiezyPodpory: Record<RodzajPodporyTarczy, readonly (readonly [number, number])[]> = { przegub: [[1, 0], [0, 1]], pretPionowy: [[0, 1]], pretPoziomy: [[1, 0]] };

export const rozpietosc = (odstepyM: readonly number[]): number => ostatni(linie(odstepyM), 'linia schematu');

export function punktySchematu({ odstepyPoziomoM, odstepyPionowoM, tarcze, prety, podpory }: SchematTarcz): Map<string, PunktSchematu> {
  const [xs, ys] = [linie(odstepyPoziomoM), linie(odstepyPionowoM)];
  const naTarczy = (k: string): number => tarcze.filter((t) => t.obrys.some((w) => kluczWezelka(w) === k)).length;
  const wiezione = [...prety.flat(), ...podpory.map((p) => p.punkt)];
  const wspolne = tarcze.flatMap((t) => t.obrys).filter((w) => naTarczy(kluczWezelka(w)) > 1);
  const wezelki = new Map([...wiezione, ...wspolne].map((w) => [kluczWezelka(w), w]));
  const poKolei = [...wezelki].toSorted(([, [x1, y1]], [, [x2, y2]]) => y2 - y1 || x1 - x2);

  return new Map(poKolei.map(([klucz, [pion, poziom]], i) => [klucz, { klucz, nazwa: LITERY[i] ?? `Z${i - LITERY.length + 1}`, xM: wymagane(xs[pion], 'pionowa linia schematu'), yM: wymagane(ys[poziom], 'pozioma linia schematu') }]));
}

export interface ObciazenieSkupione {
  xM: number;
  yM: number;
  poziomoKN: number;
  pionowoKN: number;
  momentKNm: number;
}

export function skupione(o: ObciazenieTarczy): ObciazenieSkupione {
  switch (o.rodzaj) {
    case 'sila': return { xM: o.xM, yM: o.yM, poziomoKN: bezResztek(o.PkN * Math.cos(o.katStopnie * NA_RADIANY), o.PkN), pionowoKN: bezResztek(o.PkN * Math.sin(o.katStopnie * NA_RADIANY), o.PkN), momentKNm: 0 };
    case 'moment': return { xM: o.xM, yM: o.yM, poziomoKN: 0, pionowoKN: 0, momentKNm: o.MkNm };
    case 'ciagle': return o.kierunek === 'poziomo' ? { xM: o.xM + o.dlugoscM / 2, yM: o.yM, poziomoKN: 0, pionowoKN: -o.qKNm * o.dlugoscM, momentKNm: 0 } : { xM: o.xM, yM: o.yM + o.dlugoscM / 2, poziomoKN: o.qKNm * o.dlugoscM, pionowoKN: 0, momentKNm: 0 };
    default: return o satisfies never;
  }
}

interface Niewiadome {
  naTarcze: { tarcza: number; punkt: PunktSchematu; nr: number }[];
  prety: { od: PunktSchematu; do: PunktSchematu; nr: number; kierunek: readonly [number, number] }[];
  podpory: { punkt: PunktSchematu; rodzaj: RodzajPodporyTarczy; nr: number }[];
  razem: number;
}

export const punktyTarczy = ({ obrys }: TarczaUkladu, punkty: ReadonlyMap<string, PunktSchematu>): PunktSchematu[] => [...punkty.values()].filter((p) => obrys.some((w) => kluczWezelka(w) === p.klucz));

export const punktWezelka = (punkty: ReadonlyMap<string, PunktSchematu>, w: Wezelek): PunktSchematu => wymagane(punkty.get(kluczWezelka(w)), `punkt schematu ${kluczWezelka(w)}`);

function niewiadome({ tarcze, prety, podpory }: SchematTarcz, punkty: ReadonlyMap<string, PunktSchematu>): Niewiadome {
  let razem = 0;

  const kolejne = (ile: number): number => {
    razem += ile;

    return razem - ile;
  };

  const naTarcze = tarcze.flatMap((t, tarcza) => punktyTarczy(t, punkty).map((punkt) => ({ tarcza, punkt, nr: kolejne(2) })));

  const wPretach = prety.map(([a, b]) => {
    const [od, dokad] = [punktWezelka(punkty, a), punktWezelka(punkty, b)];
    const L = Math.hypot(dokad.xM - od.xM, dokad.yM - od.yM);

    return { od, do: dokad, nr: kolejne(1), kierunek: [(dokad.xM - od.xM) / L, (dokad.yM - od.yM) / L] as const };
  });

  const wPodporach = podpory.map(({ punkt, rodzaj }) => ({ punkt: punktWezelka(punkty, punkt), rodzaj, nr: kolejne(wiezyPodpory[rodzaj].length) }));

  return { naTarcze, prety: wPretach, podpory: wPodporach, razem };
}

function policzWiezi({ tarcze, prety, podpory }: SchematTarcz, { naTarcze }: Niewiadome, punkty: ReadonlyMap<string, PunktSchematu>): LiczbaWiezi {
  const wPunkcie = [...punkty.values()].map((p) => naTarcze.filter((q) => q.punkt === p).length);
  const wezlow = wPunkcie.filter((ile) => ile === 0).length;
  const przeguby = wPunkcie.reduce((s, ile) => s + 2 * Math.max(ile - 1, 0), 0);
  const odPodpor = podpory.reduce((s, p) => s + wiezyPodpory[p.rodzaj].length, 0);

  return { tarcz: tarcze.length, wezlow, prety: prety.length, przeguby, podpory: odPodpor, wiezi: prety.length + przeguby + odPodpor, stopniSwobody: 3 * tarcze.length + 2 * wezlow };
}

interface Zebrane {
  wiersz: Float64Array;
  prawa: number;
}

function rownania(schemat: SchematTarcz, n: Niewiadome, punkty: ReadonlyMap<string, PunktSchematu>, obciazenia: readonly ObciazenieTarczy[], rozmiarM: number): Zebrane[] {
  const nowe = (wyrazy: readonly (readonly [number, number])[], prawa = 0): Zebrane => {
    const suma = new Map<number, number>();

    for (const [nr, v] of wyrazy) suma.set(nr, (suma.get(nr) ?? 0) + v);

    return { wiersz: Float64Array.from({ length: n.razem }, (_, nr) => suma.get(nr) ?? 0), prawa };
  };

  const tarcz = schemat.tarcze.flatMap((_, t) => {
    const wiezi = n.naTarcze.filter((q) => q.tarcza === t);
    const sily = obciazenia.flatMap((o) => (o.tarcza === t ? [skupione(o)] : []));

    return [
      nowe(wiezi.map((q) => [q.nr, 1]), -sily.reduce((s, q) => s + q.poziomoKN, 0)),
      nowe(wiezi.map((q) => [q.nr + 1, 1]), -sily.reduce((s, q) => s + q.pionowoKN, 0)),
      nowe(wiezi.flatMap((q) => [[q.nr, q.punkt.yM / rozmiarM], [q.nr + 1, -q.punkt.xM / rozmiarM]] as const), -sily.reduce((s, q) => s + q.poziomoKN * q.yM - q.pionowoKN * q.xM + q.momentKNm, 0) / rozmiarM),
    ];
  });

  const wezlow = [...punkty.values()].flatMap((p) => ([0, 1] as const).map((os) => nowe([
    ...n.naTarcze.flatMap((q) => (q.punkt === p ? [[q.nr + os, -1] as const] : [])),
    ...n.prety.flatMap((q) => (q.od === p ? [[q.nr, q.kierunek[os]] as const] : q.do === p ? [[q.nr, -q.kierunek[os]] as const] : [])),
    ...n.podpory.flatMap((q) => (q.punkt === p ? wiezyPodpory[q.rodzaj].map((k, i) => [q.nr + i, k[os]] as const) : [])),
  ])));

  return [...tarcz, ...wezlow];
}

const NIEZALEZNE = 1e-7;

export function rozwiazTarcze(schemat: SchematTarcz, obciazenia: readonly ObciazenieTarczy[]): RozwiazanieTarcz {
  const punkty = punktySchematu(schemat);
  const n = niewiadome(schemat, punkty);
  const liczba = policzWiezi(schemat, n, punkty);
  const rozmiarM = Math.max(rozpietosc(schemat.odstepyPoziomoM), rozpietosc(schemat.odstepyPionowoM));
  const warunki = rownania(schemat, n, punkty, obciazenia, rozmiarM);
  const r = ukladRownan(n.razem, NIEZALEZNE);

  for (const w of warunki) r.dodaj(w);

  const stan: StanUkladuTarcz = r.rzad() < warunki.length ? 'chwiejny' : liczba.wiezi > liczba.stopniSwobody ? 'przesztywniony' : 'wyznaczalny';
  const wynik = { punkty: [...punkty.values()], liczba, stan };

  if (stan !== 'wyznaczalny') return { ...wynik, sily: null };

  const x = r.rozwiazanie();
  const skala = najwiekszyModul([...x]);
  const v = (nr: number): number => bezResztek(wymagane(x[nr], 'siła w więzi'), skala);

  return {
    ...wynik,
    sily: {
      naTarcze: schemat.tarcze.map((_, t) => n.naTarcze.flatMap((q) => (q.tarcza === t ? [{ punkt: q.punkt, poziomoKN: v(q.nr), pionowoKN: v(q.nr + 1) }] : []))),
      prety: n.prety.map((q) => ({ od: q.od, do: q.do, silaKN: v(q.nr) })),
      reakcje: n.podpory.map(({ punkt, rodzaj, nr }) => ({ punkt, rodzaj, poziomoKN: rodzaj === 'pretPionowy' ? 0 : v(nr), pionowoKN: rodzaj === 'pretPoziomy' ? 0 : v(rodzaj === 'przegub' ? nr + 1 : nr) })),
    },
  };
}
