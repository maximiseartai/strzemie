import { liczba, type Wielkosc } from '../format.ts';

export const doArkusza = (v: number, format: Wielkosc): string => liczba(v, format).replace('\u2212', '-').replaceAll('\u202f', '');

export const wierszeDoSchowka = (wiersze: readonly (readonly string[])[]): string => wiersze.map((w) => w.join('\t')).join('\n');
