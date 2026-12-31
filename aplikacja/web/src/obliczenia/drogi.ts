import type { DwieDrogi } from '@strzemie/silnik';
import { liczba, zapis } from '../format.ts';
import { zapiszPare } from './zapis.ts';

export const NAZWA_DROGI = { rysa: 'Rysy', ugiecie: 'Ugięcie' } as const;

const granicaWDol = (v: number): string => zapis(Math.floor(v * 10 + 1e-9) / 10, 1);

export function uproszczenie({ rodzaj, uproszczona: u }: DwieDrogi): string {
  if (!u) return '–';
  const znak = u.wystarcza ? '≤' : '>';

  return rodzaj === 'rysa' ? `⌀${zapis(u.wartosc, 0)} ${znak} ⌀${granicaWDol(u.granica)}` : `${liczba(u.wartosc, 'sila')} ${znak} ${granicaWDol(u.granica)}`;
}

export function dokladnie({ dokladna: s }: DwieDrogi): string {
  const para = zapiszPare(s.wartosc, s.granica, s.jednostka);

  return `${para.wartosc} ${s.wartosc <= s.granica ? '≤' : '>'} ${para.granica}`;
}
