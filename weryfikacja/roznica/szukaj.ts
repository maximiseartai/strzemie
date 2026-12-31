import { losowe, SPOZA_LISTY, sprawdz, ZNANE, type Wynik, type Zapis, type Zestaw } from './proba.ts';

export const GRUPY = ['jeden powód', 'dwa powody', 'powód spoza listy'] as const;

export type Grupa = (typeof GRUPY)[number];

export interface Zadanie {
  readonly grupa: Grupa;
  readonly nr: number;
  readonly ziarno: number;
}

export const ZESTAWY: readonly Zestaw[] = ['jedna liczba', 'dwie liczby', 'cztery liczby'];

const PRZESUNIECIE_ZIARNA = { 'dwa powody': 1, 'jeden powód': 2, 'powód spoza listy': 3 } as const satisfies Record<Grupa, number>;

const NAJWYZEJ_BELEK = 3000;

const POWODY_ZNANE = Object.keys(ZNANE);

const NIE_LACZA_SIE_W_PARY = new Set(['znak', 'zaokraglenie', 'sprezyste']);

const POWODY_DO_PAR = POWODY_ZNANE.filter((powod) => !NIE_LACZA_SIE_W_PARY.has(powod));

const PIERWSZE_POWODY = {
  'jeden powód': POWODY_ZNANE,
  'dwa powody': POWODY_DO_PAR,
  'powód spoza listy': Object.keys(SPOZA_LISTY),
} as const satisfies Record<Grupa, readonly string[]>;

const WIDAC_TYLKO_W_NOSNOSCI = new Set(['sciskane', 'metoda']);

export const zestawZadania = ({ nr }: Zadanie): Zestaw => ZESTAWY[Math.floor(nr / POWODY_ZNANE.length) % ZESTAWY.length]!;

export function znajdzBelkeZPowodem(zadanie: Zadanie): Record<Zapis, Wynik> {
  const { grupa, nr, ziarno } = zadanie;

  const r = losowe(ziarno + 7_000_003 * (nr + 1) + PRZESUNIECIE_ZIARNA[grupa]);

  const mozliwe = PIERWSZE_POWODY[grupa];

  const pierwszy = mozliwe[nr % mozliwe.length]!;

  for (let i = 0; i < NAJWYZEJ_BELEK; i++) {
    const powody = grupa === 'dwa powody' ? [pierwszy, r.z(POWODY_DO_PAR)] : [pierwszy];

    if (powody[0] === powody[1]) {
      continue;
    }

    const zestaw = powody.some((powod) => WIDAC_TYLKO_W_NOSNOSCI.has(powod)) ? 'cztery liczby' : zestawZadania(zadanie);

    const wyniki = sprawdz(Math.floor(r.los() * 1e9), powody, zestaw);

    if (wyniki) {
      return wyniki;
    }
  }

  throw new Error(`Powód „${pierwszy}” niczego nie zmienia w żadnej z ${NAJWYZEJ_BELEK} belek.`);
}
