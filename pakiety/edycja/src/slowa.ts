/** Jak dokument nazywa się w linku i w zdaniach. Nowy rodzaj to jeden wpis. */
export interface SlowaDokumentu {
  /** Początek linku: same małe litery. */
  link: string;
  /** Otwarto … z linku. */
  biernik: string;
  /** Skopiuj link do … */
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

/** Bierze też dane prosto z pliku, których nikt jeszcze nie sprawdził. Nieznany rodzaj to konstrukcja z nowszego programu. */
export function slowa(tresc: unknown): SlowaDokumentu {
  if (typeof tresc !== 'object' || tresc === null || !('rodzaj' in tresc)) return SLOWA.belka;

  if (tresc.rodzaj === 'teczka') return SLOWA.teczka;

  if (tresc.rodzaj !== 'powierzchnia') return SLOWA.uklad;

  return 'praca' in tresc && tresc.praca === 'plyta' ? SLOWA.plyta : SLOWA.tarcza;
}

/** Nazwa pliku bez znaków, których nie przyjmie Windows. */
export const nazwaPliku = (nazwa: string, rozszerzenie: 'json' | 'csv' | 'dxf' | 'xlsx' | 'pdf'): string =>
  `${nazwa.replace(/[\\/:*?"<>|\p{Cc}]+/gu, ' ').replace(/\s+/g, ' ').replace(/[. ]+$/, '').trim() || 'belka'}.${rozszerzenie}`;
