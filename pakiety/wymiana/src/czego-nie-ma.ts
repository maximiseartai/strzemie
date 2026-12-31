import type { Uwaga } from '@strzemie/silnik';
import type { PrzypadekUkladu, Uklad } from '@strzemie/uklady';
import type { Uwagi } from './wynik.ts';

export type Program = 'saf' | 'robot';

interface Zostaje<T> {
  poziom: Uwaga['poziom'];
  kiedy: (v: T, u: Uklad) => boolean;
  tresc: Partial<Record<Program, string>>;
}

type Los<T> = 'przechodzi' | 'bezWplywu' | Zostaje<T>;

type KluczeKazdego<T> = T extends unknown ? keyof T : never;

const wObu = (tresc: string): Record<Program, string> => ({ saf: tresc, robot: tresc });

export const LOS_POLA: Readonly<Record<keyof Uklad, Los<Uklad>>> = {
  rodzaj: 'bezWplywu', wersja: 'bezWplywu', zapis: 'bezWplywu', zaczatek: 'bezWplywu',
  nazwa: 'przechodzi', ruchy: 'przechodzi', wezly: 'przechodzi', materialy: 'przechodzi', przekroje: 'przechodzi', prety: 'przechodzi', przypadki: 'przechodzi', obciazenia: 'przechodzi', kombinacje: 'przechodzi',
  laczniki: {
    poziom: 'blad', kiedy: (u) => (u.laczniki ?? []).length > 0,
    tresc: { saf: 'SAF nie zapisze belek, które leżą na sobie i mają wspólne samo ugięcie.', robot: 'Belek, które leżą na sobie i mają wspólne samo ugięcie, do Robota nie zapiszemy.' },
  },
  scinanie: {
    poziom: 'informacja', kiedy: (u) => u.scinanie === true,
    tresc: { saf: 'SAF nie mówi, czy ścinanie wygina pręty. Ustaw to w drugim programie, inaczej siły będą się trochę różnić.', robot: 'Sprawdź w Robocie, czy ścinanie wygina pręty, bo ustawia się to w nim osobno.' },
  },
  elementy: {
    poziom: 'informacja', kiedy: (u) => (u.elementy ?? []).length > 0,
    tresc: { saf: 'SAF nie ma prętów zbrojeniowych, więc zbrojenie nie jest w tym pliku. Jest w pliku Strzemienia.', robot: 'Zbrojenie nie idzie do Robota, tylko sam układ i obciążenia.' },
  },
  obwiednia: {
    poziom: 'informacja', kiedy: (u) => u.obwiednia !== undefined,
    tresc: wObu('Kombinacji z normy w pliku nie ma, bo drugi program układa je sam. Do porównania jest kombinacja RAZEM.'),
  },
  agent: {
    poziom: 'informacja', kiedy: (u) => (u.agent ?? []).length > 0,
    tresc: wObu('W pliku nie ma śladu, co zmienił agent AI. Ten ślad jest w pliku Strzemienia i w opisie do druku.'),
  },
  klimat: {
    poziom: 'informacja', kiedy: (u) => u.klimat !== undefined,
    tresc: wObu('Śnieg i wiatr zapisujemy jako gotowe obciążenia. Gdy zmienisz wymiary w drugim programie, same się nie przeliczą.'),
  },
};

const ZNANE_ROBOTOWI: readonly PrzypadekUkladu['dzialanie'][] = ['G', 'A', 'snieg', 'sniegGory', 'wiatr', 'temperatura', 'wyjatkowe'];

export const LOS_PRZYPADKU: Readonly<Record<KluczeKazdego<PrzypadekUkladu>, Los<PrzypadekUkladu>>> = {
  id: 'przechodzi', nazwa: 'przechodzi', ciezarWlasny: 'przechodzi', dowolnie: 'przechodzi', zKlimatu: 'bezWplywu',
  dzialanie: {
    poziom: 'informacja', kiedy: (c) => !ZNANE_ROBOTOWI.includes(c.dzialanie),
    tresc: { robot: 'Robot dostaje obciążenie użytkowe bez kategorii. Po otwarciu z powrotem ustaw ją w „Pochodzeniu”.' },
  },
  obustronny: {
    poziom: 'ostrzezenie', kiedy: (c) => c.obustronny === true,
    tresc: wObu('Obciążenie działa w obie strony, a w pliku będzie tylko ta narysowana.'),
  },
  grupa: {
    poziom: 'informacja', kiedy: (c, u) => c.grupa !== undefined && u.przypadki.some((d) => d !== c && d.grupa === c.grupa),
    tresc: { robot: 'Z tych przypadków działa jeden naraz, a plik tego nie mówi. Pilnuj tego w kombinacjach w Robocie. W kombinacji RAZEM jest tylko pierwszy.' },
  },
};

const zostajace = <T>(losy: Readonly<Record<string, Los<T>>>): Zostaje<T>[] => Object.values(losy).filter((l) => l !== 'przechodzi' && l !== 'bezWplywu');

export function powiedzCzegoNieMa(uklad: Uklad, program: Program, uwagi: Uwagi): void {
  for (const { poziom, kiedy, tresc } of zostajace(LOS_POLA)) {
    if (tresc[program] && kiedy(uklad, uklad)) uwagi.dodaj(poziom, tresc[program]);
  }

  for (const c of uklad.przypadki) {
    for (const { poziom, kiedy, tresc } of zostajace(LOS_PRZYPADKU)) {
      if (tresc[program] && kiedy(c, uklad)) uwagi.dodaj(poziom, tresc[program], c.nazwa || c.id);
    }
  }
}
