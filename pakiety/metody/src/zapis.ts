/** Oznaczenia i liczby takie jak na zajęciach. Uczelnie liczą to samo, a piszą inaczej. */
import type { WiezUkladu } from '@strzemie/uklady';
import type { Przyczyna } from './zadanie.ts';

export type Uczelnia = 'poznan' | 'poznanTarcze' | 'wroclaw' | 'szczecin';
export type LiterySztywnosci = 'EI' | 'EJ' | 'EA';
export type MetodaZapisu = 'sily' | 'przemieszczenia';

export interface Oznaczenia {
  uczelnia: Uczelnia;
  poprzeczna: 'T' | 'V';
}

export interface Symbole {
  nazwa: string;
  stopien: 'SSN' | 'n_h' | 'n_s';
  stopienKinematyczny: 'SKN' | 'SGN';
  poprzeczna: Oznaczenia['poprzeczna'];
  sztywnosc: Exclude<LiterySztywnosci, 'EA'>;
  odSil: Record<MetodaZapisu, string>;
  odTemperatury: 't' | 'T';
  wBlokadzie: 'R' | 'r';
  ogrzanie: { tex: string; napis: string };
}

const OGRZANIE = { tex: 't_0', napis: 't₀' };

export const OZNACZENIA: Record<Uczelnia, Symbole> = {
  poznan: {
    nazwa: 'Poznań', stopien: 'SSN', stopienKinematyczny: 'SKN', poprzeczna: 'T', sztywnosc: 'EI',
    odSil: { sily: 'P', przemieszczenia: 'P' }, odTemperatury: 't', wBlokadzie: 'R', ogrzanie: OGRZANIE,
  },
  poznanTarcze: {
    nazwa: 'Poznań, z tarczami', stopien: 'SSN', stopienKinematyczny: 'SGN', poprzeczna: 'T', sztywnosc: 'EJ',
    odSil: { sily: 'P', przemieszczenia: 'p' }, odTemperatury: 'T', wBlokadzie: 'r', ogrzanie: { tex: String.raw`\Delta t_0`, napis: 'Δt₀' },
  },
  wroclaw: {
    nazwa: 'Wrocław', stopien: 'n_h', stopienKinematyczny: 'SKN', poprzeczna: 'V', sztywnosc: 'EI',
    odSil: { sily: 'F', przemieszczenia: 'F' }, odTemperatury: 't', wBlokadzie: 'R', ogrzanie: OGRZANIE,
  },
  szczecin: {
    nazwa: 'Szczecin', stopien: 'n_s', stopienKinematyczny: 'SKN', poprzeczna: 'T', sztywnosc: 'EI',
    odSil: { sily: '0', przemieszczenia: '0' }, odTemperatury: 't', wBlokadzie: 'R', ogrzanie: OGRZANIE,
  },
};

export const symbole = ({ uczelnia }: Oznaczenia): Symbole => OZNACZENIA[uczelnia];

export const symbolStopnia = (symbol: Symbole['stopien'] | Symbole['stopienKinematyczny']): string => (symbol.startsWith('n') ? symbol : String.raw`\text{${symbol}}`);

export function indeksPrzyczyny(o: Oznaczenia, p: Przyczyna, metoda: MetodaZapisu = 'sily'): string {
  const { odSil, odTemperatury } = symbole(o);

  return { sily: odSil[metoda], temperatura: odTemperatury, osiadanie: String.raw`\Delta` }[p];
}

/** Wykres od X = 1. We Wrocławiu z kreską i numerem u góry. */
export const wykresJednostkowy = (o: Oznaczenia, co: string, i: number): string => (o.uczelnia === 'wroclaw' ? String.raw`\bar{${co}}^{${i}}` : `${co}_{${i}}`);

export function wykresPrzyczyny(o: Oznaczenia, co: string, p: Przyczyna, metoda: MetodaZapisu = 'sily'): string {
  const indeks = indeksPrzyczyny(o, p, metoda);

  return o.uczelnia === 'wroclaw' ? String.raw`\bar{${co}}^{${indeks}}` : `${co}_{${indeks}}`;
}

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
