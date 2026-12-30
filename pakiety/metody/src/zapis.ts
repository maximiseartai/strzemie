/** Oznaczenia i liczby takie jak na zajęciach. Uczelnie liczą to samo, a piszą inaczej. */
import type { WiezUkladu } from '@strzemie/uklady';
import type { Przyczyna } from './zadanie.ts';

export type Uczelnia = 'poznan' | 'wroclaw' | 'szczecin';
export interface Oznaczenia {
  uczelnia: Uczelnia;
  /** Litera siły poprzecznej. W Poznaniu V to reakcja pionowa, więc siła poprzeczna jest T. */
  poprzeczna: 'T' | 'V';
}
export const OZNACZENIA: Record<Uczelnia, { nazwa: string; stopien: string; poprzeczna: Oznaczenia['poprzeczna'] }> = {
  poznan: { nazwa: 'Poznań', stopien: 'SSN', poprzeczna: 'T' },
  wroclaw: { nazwa: 'Wrocław', stopien: 'n_h', poprzeczna: 'V' },
  szczecin: { nazwa: 'Szczecin', stopien: 'n_s', poprzeczna: 'T' },
};

/** Indeks stanu od obciążenia: δ₁P, δ₁F albo δ₁₀. Temperatura i osiadanie mają wszędzie t i Δ. */
export const indeksPrzyczyny = (o: Oznaczenia, p: Przyczyna): string =>
  (p === 'temperatura' ? 't' : p === 'osiadanie' ? String.raw`\Delta` : { poznan: 'P', wroclaw: 'F', szczecin: '0' }[o.uczelnia]);
/** Wykres od X = 1. We Wrocławiu z kreską i numerem u góry. */
export const wykresJednostkowy = (o: Oznaczenia, co: string, i: number): string => (o.uczelnia === 'wroclaw' ? String.raw`\bar{${co}}^{${i}}` : `${co}_{${i}}`);
export const wykresPrzyczyny = (o: Oznaczenia, co: string, p: Przyczyna): string => (o.uczelnia === 'wroclaw' ? String.raw`\bar{${co}}^{${indeksPrzyczyny(o, p)}}` : `${co}_{${indeksPrzyczyny(o, p)}}`);

const CYFRY = 4;

/** Cztery cyfry znaczące z przecinkiem, tekst. Duże i małe liczby bez potęg, bo tak pisze się je na kartce. */
export function czteryCyfry(v: number): string {
  if (!Number.isFinite(v)) return '–';
  const z = Number(v.toPrecision(CYFRY));
  if (z === 0) return '0';
  const rzad = Math.floor(Math.log10(Math.abs(z)));
  const miejsca = Math.min(Math.max(CYFRY - 1 - rzad, 0), 9);
  // Równe liczby bez zer na końcu: 4 zamiast 4,000.
  const tekst = z.toFixed(miejsca).replace(/\.?0+$/, (m) => (m.startsWith('.') || miejsca > 0 ? '' : m)).replace('.', ',').replace('-', '\u2212');
  // Od pięciu cyfr liczba dostaje wąski odstęp co trzy, jak w reszcie programu.
  return Math.abs(z) >= 1e4 ? tekst.replace(/(\d)(?=(\d{3})+$)/g, '$1\u202f') : tekst;
}
/** To samo w LaTeX-u. */
export const tex4 = (v: number): string => czteryCyfry(v).replace(',', '{,}').replace('\u2212', '-').replaceAll('\u202f', '\\,').replace('–', String.raw`\text{–}`);

/** Nazwa indeksu w LaTeX-u. Nazwa dłuższa niż litera z numerem idzie jako tekst. */
export const texNazwy = (id: string): string => (/^[A-Za-z][0-9]*$/.test(id) ? id : String.raw`\text{${id.replace(/[\\{}$&#^_%~]/g, ' ')}}`);

/** Co jest w miejscu więzi: litera siły i węzeł albo pręt. */
export function symbolWiezi(w: WiezUkladu, nazwaWezla: (w: WiezUkladu) => string): string {
  if (w.co === 'koniec' && w.ruch === 'wzdluz') return `N_{${texNazwy(w.pret)}}`;
  const litera = w.ruch === 'x' ? 'H' : w.ruch === 'y' ? 'V' : w.ruch === 'z' ? 'R' : 'M';
  return `${litera}_{${texNazwy(nazwaWezla(w))}}`;
}
