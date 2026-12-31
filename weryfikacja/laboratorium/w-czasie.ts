/**
 * Ugięcie w czasie porównane z badaniami długotrwałymi: S. Nejadi, UNSW 2005, 6 belek i 6 płyt obciążonych w wieku 14 dni
 * i mierzonych przez 380 dni. Dane: research/dane/przyklady-zmeczenie-drgania.json, próby CZ-*.
 *
 *   npx tsx weryfikacja/laboratorium/w-czasie.ts
 *
 * Liczymy dwa razy. „w ciemno”: tak jak zrobi to użytkownik, który zna tylko średnią wytrzymałość na ściskanie, a pełzanie i skurcz bierze z normy.
 * „z pomiarów”: ze zmierzonym modułem, wytrzymałością na rozciąganie, pełzaniem i skurczem, więc zostaje błąd samej metody.
 */
import { readFileSync } from 'node:fs';
import { nowyProjekt, ugiecieWCzasie, zbudujModel, type Model, type OpcjeCzasu, type Projekt } from '@strzemie/silnik';

interface Proba {
  id: string;
  dane: { b: number; h: number; d: number; As: number; L: number; M_srodek_kNm: number; obciazenie: string; Ec: number; fct: number; wiek_dni: number[]; ugiecie_zmierzone: number[] };
}

const WIEK_OBCIAZENIA = 14;
/** Średnia wytrzymałość na ściskanie po 28 dniach, MPa, i pomiary na próbkach towarzyszących. Tabl. 6.1 do 6.4 pracy. */
const FCM = 24.8;
const POMIARY = {
  wiek: [14, 16, 21, 27, 53, 96, 136, 200, 242, 332, 394],
  phi: [0, 0.14, 0.36, 0.48, 0.92, 1.15, 1.29, 1.4, 1.5, 1.64, 1.71],
  skurcz: [0, 14.2, 109, 179, 403, 591, 731, 772, 784, 816, 825],
};
/** Siła w jednej trzeciej rozpiętości, kN. Resztę momentu w środku daje ciężar. Płyty mają obciążenie równomierne. */
const SILA: Record<string, number> = { 'CZ-B1-a': 18.6, 'CZ-B1-b': 11.8, 'CZ-B2-a': 18.6, 'CZ-B2-b': 11.8, 'CZ-B3-a': 27, 'CZ-B3-b': 15.2 };

const miedzy = (wartosci: readonly number[]) => (t: number): number => {
  const wiek = Math.min(t + WIEK_OBCIAZENIA, POMIARY.wiek.at(-1)!);
  const i = Math.max(1, POMIARY.wiek.findIndex((w) => w >= wiek));
  const [a, b] = [POMIARY.wiek[i - 1]!, POMIARY.wiek[i]!];
  return wartosci[i - 1]! + ((wartosci[i]! - wartosci[i - 1]!) * (wiek - a)) / (b - a);
};

function projekt({ id, dane: { b, h, d, As, L, M_srodek_kNm: M } }: Proba): Projekt {
  const p = nowyProjekt();
  const dl = L / 1000;
  const srednica = id.startsWith('CZ-B') ? 16 : 12;
  const P = SILA[id] ?? 0;
  const q = ((M - (P * dl) / 3) * 8) / dl ** 2;
  p.nazwa = id;
  p.belka = { dlugosc: dl, podpory: [0, dl].map((x, i) => ({ ...p.belka.podpory[i]!, x, szerokosc: 100 })) };
  p.przekroj = { ksztalt: 'prostokat', b, h };
  p.materialy = { ...p.materialy, betonZBadan: { srednia: FCM } };
  p.srodowisko = { ...p.srodowisko, wilgotnosc: 50, wiekObciazenia: WIEK_OBCIAZENIA };
  p.zbrojenie = {
    otulina: h - d - srednica / 2, strzemiona: [], polki: null,
    prety: [{ id: 'd', polozenie: 'dol', warstwa: 1, liczba: Math.round(As / ((Math.PI * srednica ** 2) / 4)), srednica, odX: 0, doX: dl }],
  };
  p.ciezarWlasny = false;
  p.obciazenia = [
    { id: 'q', nazwa: 'Ciężar i obciążenie równomierne', dzialanie: 'G', rodzaj: 'liniowe', x1: 0, x2: dl, q1: q, q2: q, mimosrod: 0 },
    ...(P > 0 ? [1, 2].map((k) => ({ id: `P${k}`, nazwa: `P${k}`, dzialanie: 'G' as const, rodzaj: 'sila' as const, x: (k * dl) / 3, P, mimosrod: 0 })) : []),
  ];
  return p;
}

export interface WynikBadania {
  id: string;
  /** Dni od obciążenia. */
  czasy: number[];
  zmierzone: number[];
  policzone: number[];
  od: number[];
  do: number[];
}

export function porownajWCzasie(sposob: 'w ciemno' | 'z pomiarów'): WynikBadania[] {
  const { przyklady } = JSON.parse(readFileSync(new URL('../../pakiety/silnik/testy/dane/przyklady-zmeczenie-drgania.json', import.meta.url), 'utf8')) as { przyklady: Proba[] };
  return przyklady.filter((p) => /^CZ-[BS]\d/.test(p.id)).map((p) => {
    const czasy = p.dane.wiek_dni.map((w) => w - WIEK_OBCIAZENIA);
    let model: Model = zbudujModel(projekt(p));
    let opcje: OpcjeCzasu = { czasy };
    if (sposob === 'z pomiarów') {
      const zmierzony = { Ecm: p.dane.Ec, fctm: p.dane.fct };
      model = { ...model, beton: { ...model.beton, ...zmierzony }, beton28: { ...model.beton28, ...zmierzony } };
      const [phi, skurcz] = [miedzy(POMIARY.phi), miedzy(POMIARY.skurcz)];
      opcje = { czasy, phi, epsCs: (t) => skurcz(t) * 1e-6 };
    }
    const [c] = ugiecieWCzasie({ model }, opcje)!.czesci;
    return { id: p.id, czasy, zmierzone: p.dane.ugiecie_zmierzone, policzone: c!.w, od: c!.od, do: c!.do };
  });
}

export interface Rozrzut {
  /** Średni błąd i odchylenie standardowe, ułamek wartości zmierzonej. */
  sredni: number;
  odchylenie: number;
  najmniej: number;
  najwiecej: number;
  /** Jaka część pomiarów mieści się w podanym zakresie. */
  wZakresie: number;
  ile: number;
}

/** @param chwila które pomiary brać: pierwszy, ostatni czy wszystkie po pierwszym */
export function rozrzut(wyniki: readonly WynikBadania[], chwila: 'od razu' | 'na końcu' | 'potem'): Rozrzut {
  const punkty = wyniki.flatMap((w) => w.czasy.map((_, i) => ({ i, blad: w.policzone[i]! / w.zmierzone[i]! - 1, w: w.zmierzone[i]! >= w.od[i]! && w.zmierzone[i]! <= w.do[i]!, n: w.czasy.length })))
    .filter(({ i, n }) => (chwila === 'od razu' ? i === 0 : chwila === 'na końcu' ? i === n - 1 : i > 0));
  const bledy = punkty.map((p) => p.blad);
  const sredni = bledy.reduce((s, v) => s + v, 0) / bledy.length;
  return {
    sredni, odchylenie: Math.sqrt(bledy.reduce((s, v) => s + (v - sredni) ** 2, 0) / bledy.length),
    najmniej: Math.min(...bledy), najwiecej: Math.max(...bledy), wZakresie: punkty.filter((p) => p.w).length / punkty.length, ile: punkty.length,
  };
}

if (process.argv[1]?.endsWith('w-czasie.ts')) {
  const proc = (v: number) => `${v >= 0 ? '+' : ''}${(100 * v).toFixed(0)}%`;
  for (const sposob of ['w ciemno', 'z pomiarów'] as const) {
    const wyniki = porownajWCzasie(sposob);
    console.log(`\n${sposob}`);
    for (const w of wyniki) console.log(w.id.padEnd(9), w.czasy.map((t, i) => `${t} d: ${w.policzone[i]!.toFixed(1)} [${w.od[i]!.toFixed(1)}–${w.do[i]!.toFixed(1)}] / ${w.zmierzone[i]!.toFixed(1)}`).filter((_, i) => [0, 3, 6, 10].includes(i)).join('   '));
    for (const chwila of ['od razu', 'potem', 'na końcu'] as const) {
      const r = rozrzut(wyniki, chwila);
      console.log(`${chwila.padEnd(9)} średnio ${proc(r.sredni)}, odchylenie ${(100 * r.odchylenie).toFixed(0)}%, od ${proc(r.najmniej)} do ${proc(r.najwiecej)}, w zakresie ${(100 * r.wZakresie).toFixed(0)}% z ${r.ile}`);
    }
  }
}
