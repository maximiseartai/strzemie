/** Przekrój w SAF i z powrotem. Obok kształtu stoją zawsze pole i momenty bezwładności, z których policzono siły. */
import { geometriaPrzekroju, wGranicach, type Przekroj } from '@strzemie/silnik';
import type { CechyPreta, PrzekrojUkladu } from '@strzemie/uklady';
import { z } from 'zod';
import type { Uwagi } from '../wynik.ts';
import type { Wiersz, WierszSaf } from './arkusze.ts';

export interface PrzekrojSaf {
  wiersz: Wiersz;
  /** Wiersz arkusza CompositeShapeDef, gdy SAF nie ma nazwy na ten kształt. */
  obrys?: Wiersz;
  /** Wymiary, które zobaczy drugi program, m. Od nich zależy krzywizna od nierównego ogrzania. */
  h: number;
  b: number;
}

/** Profil z tablic. SAF zapisuje go samą nazwą, a drugi program bierze resztę ze swojej biblioteki. */
const PROFIL = /^(IPE|HEA|HEB|HEM|IPN|UPN|UPE)\s*\d+$/i;
const DWUTEOWNIK_WALCOWANY = 1;
const CEOWNIK_WALCOWANY = 5;

const wymiary = (...v: number[]) => v.join(';');

function ksztaltSaf(p: Przekroj): { shape: string; parametry: string } | null {
  switch (p.ksztalt) {
    case 'prostokat': return { shape: 'Rectangle', parametry: wymiary(p.h, p.b) };
    case 'teowy': return p.polka === 'gora' ? { shape: 'T section', parametry: wymiary(p.h, p.bf, p.hf, p.bw) } : null;
    case 'trapezowy': return { shape: 'Trapezoid', parametry: wymiary(p.h, p.bg, p.bd) };
    case 'dwuteowy': return p.skosG === 0 && p.skosD === 0 ? { shape: 'I section', parametry: wymiary(p.h, p.bg, p.bd, p.hd, p.hg, p.bw) } : null;
    case 'skrzynkowy':
    case 'katowy': return null;
    default: return p satisfies never;
  }
}

/** @param przestrzen czy pręty wyginają się też w bok */
export function przekrojDoSaf(nazwa: string, material: string, p: PrzekrojUkladu, c: CechyPreta, przestrzen: boolean, uwagi: Uwagi): PrzekrojSaf {
  const liczby: Wiersz = { 'A [m2]': c.A, 'Iy [m4]': c.I, 'Iz [m4]': c.Ibok, 'It [m4]': c.J };
  const wspolne: Wiersz = { Name: nazwa, Material: material, ...liczby };
  if (p.rodzaj === 'ksztalt') {
    const [h, b] = [c.h!, c.b!];
    const s = ksztaltSaf(p.ksztalt);
    if (s) return { wiersz: { ...wspolne, 'Cross-section Type': 'Parametric', Shape: s.shape, 'Parameters [mm]': s.parametry }, h, b };
    // Kawałki betonu są trapezami, więc każdy jest jednym obrysem. Ich y rośnie od czytelnika, a nasze z do niego. Kolejność przeciwna do
    // zegara oznacza beton, zgodna oznaczałaby otwór.
    const obrysy = geometriaPrzekroju(p.ksztalt).kawalki.map(({ y0, y1, dol, gora }) =>
      [[dol.do, y0], [dol.od, y0], [gora.od, y1], [gora.do, y1]].map(([wBok, y]) => `${-wBok! + 0};${y}`).join('|'));
    const obrys: Wiersz = { Name: nazwa };
    obrysy.forEach((o, i) => { obrys[`Material name ${i + 1}`] = material; obrys[`Polygon contour ${i + 1}`] = o; });
    uwagi.dodaj('informacja', 'SAF nie ma nazwy na ten kształt, więc zapisujemy sam obrys. Po ponownym wczytaniu zostaną tylko pole i momenty bezwładności.', p.id);
    return { wiersz: { ...wspolne, 'Cross-section Type': 'General', Profile: nazwa }, obrys, h, b };
  }
  // SAF ma nazwę na koło, ale jej tu jeszcze nie zapisujemy: idzie jak przekrój podany liczbami.
  const profil = p.rodzaj === 'kolo' ? undefined : p.nazwa?.trim();
  if (profil && PROFIL.test(profil)) {
    return {
      wiersz: { ...wspolne, 'Cross-section Type': 'Manufactured', Profile: profil.replace(/\s+/g, '').toUpperCase(), 'Form code': /^U/i.test(profil) ? CEOWNIK_WALCOWANY : DWUTEOWNIK_WALCOWANY },
      h: c.h ?? 0, b: c.b ?? 0,
    };
  }
  // Prostokąt o tym samym polu i tym samym momencie bezwładności: program, który czyta sam kształt, dostanie w płaszczyźnie te same siły.
  const h = Math.sqrt((12 * c.I) / c.A);
  const b = c.A / h;

  uwagi.dodaj('informacja', 'Przekrój jest w pliku zastępczym prostokątem o tym samym polu i momencie bezwładności. Siły będą dobre, ale naprężeń i zbrojenia z drugiego programu nie bierz.', p.id);

  if (przestrzen && Math.abs((h * b ** 3) / 12 - c.Ibok) > 0.01 * c.Ibok) {
    uwagi.dodaj('informacja', 'W bok zastępczy prostokąt ma inną sztywność niż podana. Program, który czyta sam kształt, policzy w bok inne siły.', p.id);
  }
  return { wiersz: { ...wspolne, 'Cross-section Type': 'Parametric', Shape: 'Rectangle', 'Parameters [mm]': wymiary(h * 1000, b * 1000) }, h, b };
}

function ksztaltZSaf(shape: string, p: readonly number[]): Przekroj | null {
  const [a, b, c, d, e, f] = p as [number, number, number, number, number, number];
  switch (shape) {
    case 'rectangle': return { ksztalt: 'prostokat', h: a, b };
    case 'tsection': return b >= d && c < a ? { ksztalt: 'teowy', h: a, bf: b, hf: c, bw: d, polka: 'gora' } : null;
    case 'trapezoid': return { ksztalt: 'trapezowy', h: a, bg: b, bd: c };
    case 'isection': return f <= Math.min(b, c) && d + e < a ? { ksztalt: 'dwuteowy', h: a, bg: b, bd: c, hd: d, hg: e, bw: f, skosG: 0, skosD: 0 } : null;
    default: return null;
  }
}

const ILE_WYMIAROW: Record<string, number> = { rectangle: 2, tsection: 4, trapezoid: 3, isection: 6 };

/**
 * Liczby z pliku mają pierwszeństwo przed kształtem, bo z nich policzono siły. Beton potrzebuje kształtu do wymiarowania, więc zostaje
 * przy nim, gdy zgadza się zginanie. null = plik nie podaje ani znanego kształtu, ani pola i momentów bezwładności.
 */
const zWymiar = wGranicach('wymiar');

const zWymiary = z.object({ h: zWymiar, b: zWymiar });

const miesciSie = (v: number): boolean => zWymiar.safeParse(v).success;

export function przekrojZSaf(id: string, w: WierszSaf, beton: boolean): PrzekrojUkladu | null {
  const shape = w.wybor('Shape');
  const p = w.lista('Parameters [mm]').map((v) => Number(v.replace(',', '.')));
  const ksztalt = p.length >= (ILE_WYMIAROW[shape] ?? Infinity) && p.every(miesciSie) ? ksztaltZSaf(shape, p) : null;
  const wymiaryProstokata = zWymiary.safeParse({ h: p[0], b: p[1] });
  const [A, I, Ibok, J] = [w.liczba('A [m2]'), w.liczba('Iy [m4]'), w.liczba('Iz [m4]'), w.liczba('It [m4]')];
  const saLiczby = A !== undefined && I !== undefined && A > 0 && I > 0;
  if (ksztalt && (beton || !saLiczby)) {
    const g = geometriaPrzekroju(ksztalt);
    const blisko = (a: number, b: number | undefined) => b === undefined || Math.abs(a - b) <= 0.02 * a;
    if (!saLiczby || (blisko(g.A * 1e-6, A) && blisko(g.I * 1e-12, I) && blisko(g.Ibok * 1e-12, Ibok))) return { id, rodzaj: 'ksztalt', ksztalt };
  }
  if (!saLiczby) return null;
  const nazwa = w.tekst('Profile').slice(0, 80);
  return {
    id, rodzaj: 'wlasny', ...(nazwa && { nazwa }), A: A * 1e4, I: I * 1e8, ...(Ibok && { Ibok: Ibok * 1e8 }), ...(J && { J: J * 1e8 }),
    ...(shape === 'rectangle' && wymiaryProstokata.success && wymiaryProstokata.data),
  };
}
