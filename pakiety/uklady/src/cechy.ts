/** Sztywność i ciężar pręta z jego przekroju i materiału. Tutaj kończą się milimetry i MPa: wszystko dalej jest w kN i m. */
import {
  betonKlasy, betonWWieku, betonZBadan, betonZKruszywem, DOMYSLNE, geometriaPrzekroju, skrecanieSprezyste, type Beton, type Geometria, type Przekroj,
} from '@strzemie/silnik';
import type { Material, PrzekrojUkladu } from './schemat.ts';

/** Przekrój w m, bez materiału. Gdy dokument podaje samą sztywność, A oznacza EA, I oznacza EI, a E i G są jedynką. */
interface Ksztalt {
  A: number;
  I: number;
  Ibok: number;
  /** Moment dewiacji. Różny od zera tylko w przekroju bez osi symetrii. */
  D: number;
  J: number;
  /** Pole ścinane w pionie i w bok. Nieskończoność = ścinanie pręta nie wygina. */
  Av: number;
  AvBok: number;
  /** Środek ciężkości i środek ścinania od spodu, środek ciężkości od osi w bok. */
  yc: number;
  yScinania: number;
  zc: number;
  h: number | null;
  b: number | null;
}

export interface CechyPreta extends Ksztalt {
  /** Nieskończoność = pręt nierozciągliwy. Liczbę dobiera wtedy `zbudujModel`, bo zależy od sąsiadów. */
  EA: number;
  GJ: number;
  E: number;
  G: number;
  alfaT: number;
  /** kN/m. */
  ciezar: number;
}

/** 3.1.3(4): beton bez rys. */
const POISSON_BETONU = 0.2;
/** 3.1.3(5), 1/°C. */
const ALFA_T_BETONU = 10e-6;
const ALFA_T_STALI = 12e-6;
const POISSON_STALI = 0.3;

const PODZIAL = 400;

/**
 * Pole, które przy stałym naprężeniu odkształciłoby się od siły poprzecznej tak samo jak przekrój: I²/∫(S²/b)dy. Dla prostokąta 5/6 pola,
 * dla przekroju z półkami prawie sam środnik. @param szerokosc wymiar przekroju w poprzek siły w odległości `t` od jego początku
 */
function poleScinane(od: number, dokad: number, srodek: number, I: number, szerokosc: (t: number) => number): number {
  const krok = (dokad - od) / PODZIAL;
  let S = 0;
  let suma = 0;
  for (let i = 0; i < PODZIAL; i++) {
    const t = od + (i + 0.5) * krok;
    const b = szerokosc(t);
    const pol = (b * krok * (t - srodek)) / 2;
    S += pol;
    if (b > 0) suma += (S * S * krok) / b;
    S += pol;
  }
  return (I * I) / suma;
}

/** @param d m */
function zKola(d: number): Ksztalt {
  const [A, I] = [(Math.PI * d ** 2) / 4, (Math.PI * d ** 4) / 64];
  return { A, I, Ibok: I, D: 0, J: 2 * I, Av: 0.9 * A, AvBok: 0.9 * A, yc: d / 2, yScinania: d / 2, zc: 0, h: d, b: d };
}

/** Wysokość betonu na pionowej prostej z = const. */
const wysokoscPrzy = ({ kawalki }: Geometria) => (z: number): number => kawalki.reduce((s, { y0, y1, dol, gora }) => {
  // Boki kawałka są proste, więc część wysokości wewnątrz niego to przedział.
  let [a, b] = [0, 1];
  for (const [p, q, znak] of [[dol.od, gora.od, 1], [dol.do, gora.do, -1]] as const) {
    const [f0, f1] = [znak * (z - p), znak * (z - q)];
    if (f0 < 0 && f1 < 0) return s;
    if (f0 < 0) a = Math.max(a, f0 / (f0 - f1));
    if (f1 < 0) b = Math.min(b, f0 / (f0 - f1));
  }
  return s + Math.max(0, b - a) * (y1 - y0);
}, 0);

function zGeometrii(przekroj: Przekroj): Ksztalt {
  const g = geometriaPrzekroju(przekroj);
  const { od, do: dokad } = g.szerokoscCalkowita;
  return {
    A: g.A * 1e-6, I: g.I * 1e-12, Ibok: g.Ibok * 1e-12, D: g.D * 1e-12, J: skrecanieSprezyste(g).J * 1e-12,
    Av: poleScinane(0, g.h, g.yc, g.I, (y) => g.szerokosc(y)) * 1e-6,
    AvBok: poleScinane(od, dokad, g.zc, g.Ibok, wysokoscPrzy(g)) * 1e-6,
    yc: g.yc / 1000, yScinania: g.yScinania / 1000, zc: g.zc / 1000, h: g.h / 1000, b: (dokad - od) / 1000,
  };
}

/**
 * Skręcanie liczy się milisekundy, a przy przeciąganiu węzła układ przelicza się w każdej klatce, więc policzone kształty zostają.
 * Klucz to same wymiary: ten sam przekrój w innym dokumencie jest tym samym przekrojem.
 */
const policzone = new Map<string, Ksztalt>();
const NAJWIECEJ_KSZTALTOW = 500;

type Sztywnosc = Extract<PrzekrojUkladu, { rodzaj: 'sztywnosc' }>;

function zeSztywnosci(p: Sztywnosc): CechyPreta {
  // Pręt kratownicy bez EI nie ma się od czego wygiąć, więc brak liczby nic nie zmienia. Uzupełnia ją `zbudujModel`.
  const { EI = NaN, EIbok = EI, EA = Infinity, GJ = EI, alfaT = ALFA_T_STALI, ciezar = 0, h, b } = p;
  const srodek = (h ?? 0) / 2000;
  return {
    E: 1, G: 1, A: EA, EA, I: EI, Ibok: EIbok, D: 0, J: GJ, GJ, Av: Infinity, AvBok: Infinity, alfaT, ciezar,
    yc: srodek, yScinania: srodek, zc: 0, h: h === undefined ? null : h / 1000, b: b === undefined ? null : b / 1000,
  };
}

function ksztalt(p: Exclude<PrzekrojUkladu, Sztywnosc>): Ksztalt {
  if (p.rodzaj === 'wlasny') {
    const [I, Ibok] = [p.I * 1e-8, (p.Ibok ?? p.I) * 1e-8];
    const srodek = (p.h ?? 0) / 2000;
    return {
      A: p.A * 1e-4, I, Ibok, D: 0, J: p.J === undefined ? I + Ibok : p.J * 1e-8, Av: p.Av === undefined ? Infinity : p.Av * 1e-4,
      AvBok: p.AvBok === undefined ? Infinity : p.AvBok * 1e-4, yc: srodek, yScinania: srodek, zc: 0,
      h: p.h === undefined ? null : p.h / 1000, b: p.b === undefined ? null : p.b / 1000,
    };
  }
  if (p.rodzaj === 'kolo') return zKola(p.srednica / 1000);
  const klucz = JSON.stringify(p.ksztalt);
  let k = policzone.get(klucz);
  if (!k) {
    if (policzone.size >= NAJWIECEJ_KSZTALTOW) policzone.clear();
    policzone.set(klucz, (k = zGeometrii(p.ksztalt)));
  }
  return k;
}

/** Beton pręta w chwili obciążenia i po 28 dniach. Z odwiertów zbadano go już w swoim wieku, tak jak w `zbudujModel` silnika. */
export function betonMaterialu(m: Extract<Material, { rodzaj: 'beton' }>): { beton: Beton; beton28: Beton } {
  const beton28 = betonZKruszywem(m.betonZBadan ? betonZBadan(m.betonZBadan) : betonKlasy(m.beton), m.rodzajKruszywa ?? DOMYSLNE.rodzajKruszywa);
  return { beton28, beton: m.betonZBadan ? beton28 : betonWWieku(beton28, m.wiek ?? 28, m.cement ?? DOMYSLNE.cement) };
}

export interface CechyMaterialu {
  eMPa: number;
  gMPa: number;
  alfaT: number;
  ciezarKNm3: number;
}

export function cechyMaterialu(m: Material): CechyMaterialu {
  if (m.rodzaj === 'wlasny') {
    const { E, G = E / (2 * (1 + POISSON_STALI)), alfaT = ALFA_T_STALI, ciezar = 0 } = m;

    return { eMPa: E, gMPa: G, alfaT, ciezarKNm3: ciezar };
  }
  const { Ecm } = betonMaterialu(m).beton;

  return { eMPa: Ecm, gMPa: Ecm / (2 * (1 + POISSON_BETONU)), alfaT: ALFA_T_BETONU, ciezarKNm3: m.ciezar };
}

const NA_KPA = 1e3;

/** @param scinanie czy siła poprzeczna też wygina pręt */
export function cechyPreta(przekroj: PrzekrojUkladu, material: Material | undefined, scinanie: boolean): CechyPreta {
  if (przekroj.rodzaj === 'sztywnosc') return zeSztywnosci(przekroj);
  if (!material) throw new Error(`Przekrój ${przekroj.id} nie ma materiału.`);
  const k = ksztalt(przekroj);
  const { eMPa, gMPa, alfaT, ciezarKNm3: ciezar } = cechyMaterialu(material);
  const [E, G] = [eMPa * NA_KPA, gMPa * NA_KPA];
  return { ...k, ...(!scinanie && { Av: Infinity, AvBok: Infinity }), E, G, EA: E * k.A, GJ: G * k.J, alfaT, ciezar: ciezar * k.A };
}
