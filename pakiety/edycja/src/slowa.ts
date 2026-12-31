import { jestPolami, type Json } from './json.ts';

export interface SlowaDokumentu {
  link: string;
  biernik: string;
  dopelniacz: string;
  mianownik: string;
  uszkodzony: string;
}

const SLOWA = {
  belka: { link: 'belka', mianownik: 'belka', biernik: 'belkę', dopelniacz: 'belki', uszkodzony: 'Zapisana belka jest uszkodzona' },
  uklad: { link: 'konstrukcja', mianownik: 'konstrukcja', biernik: 'konstrukcję', dopelniacz: 'konstrukcji', uszkodzony: 'Zapisana konstrukcja jest uszkodzona' },
  teczka: { link: 'strop', mianownik: 'strop', biernik: 'strop', dopelniacz: 'stropu', uszkodzony: 'Zapisany strop jest uszkodzony' },
  tarcza: { link: 'powierzchnia', mianownik: 'ściana', biernik: 'ścianę', dopelniacz: 'ściany', uszkodzony: 'Zapisana ściana jest uszkodzona' },
  plyta: { link: 'powierzchnia', mianownik: 'płyta', biernik: 'płytę', dopelniacz: 'płyty', uszkodzony: 'Zapisana płyta jest uszkodzona' },
} satisfies Record<string, SlowaDokumentu>;

export function slowa(tresc: Json): SlowaDokumentu {
  if (!jestPolami(tresc) || tresc.rodzaj === undefined) return SLOWA.belka;

  if (tresc.rodzaj === 'teczka') return SLOWA.teczka;

  if (tresc.rodzaj !== 'powierzchnia') return SLOWA.uklad;

  return tresc.praca === 'plyta' ? SLOWA.plyta : SLOWA.tarcza;
}

export const nazwaPliku = (nazwa: string, rozszerzenie: 'json' | 'csv' | 'dxf' | 'pdf' | 'str' | 'xlsx' | 'docx' | 'png' | 'svg' | 'zip'): string =>
  `${nazwa.replace(/[\\/:*?"<>|\p{Cc}]+/gu, ' ').replace(/\s+/g, ' ').replace(/[. ]+$/, '').trim() || 'belka'}.${rozszerzenie}`;
