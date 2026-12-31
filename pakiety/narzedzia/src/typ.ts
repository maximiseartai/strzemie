import { zPolaJson, type Json, type PolaJson } from '@strzemie/edycja/json';
import type { z } from 'zod';
import { BladNarzedzia } from './blad.ts';
import { KOMUNIKATY, oknoWersji, type Migawka, type Odpowiedz, type Okno, type Polecenie, type Zlecajacy } from './okno.ts';
import { mowPoPolsku } from './polskie-bledy.ts';
import { cytat, razem, zdanie, type Zdanie } from './zdanie.ts';
import { wykonaneBezWyniku, zrobione } from './zrobione.ts';

mowPoPolsku();

export type Dostep = 'odczyt' | 'zapis' | 'otwarcie' | 'widok';

export { BladNarzedzia };

const DOZWOLONE = {
  odczyt: ['migawka', 'zapisane'],
  zapis: ['migawka', 'zapisane', 'zapisz', 'cofnij', 'ponow'],
  otwarcie: ['migawka', 'zapisane', 'otworz', 'otworzZapisany', 'zapiszKopie', 'usunZapisany', 'uloz'],
  widok: ['migawka', 'zapisane', 'ekran', 'pobierz', 'notka'],
} as const satisfies Record<Dostep, readonly Polecenie['co'][]>;

export interface OknoOdczytu {
  wykonaj(polecenie: Extract<Polecenie, { co: (typeof DOZWOLONE)['odczyt'][number] }>, zlecajacy: Zlecajacy): Promise<Odpowiedz>;
}

type ZmianyDostepu = { readonly [D in Dostep]: Extract<Polecenie, { co: Exclude<(typeof DOZWOLONE)[D][number], (typeof DOZWOLONE)['odczyt'][number]> }> };

type Zmiana<D extends Dostep> = ZmianyDostepu[D];

interface Zrobione {
  readonly wersja: string;
  readonly odpowiedz: Odpowiedz;
}

interface ZrobioneIOdczytane extends Zrobione {
  readonly migawka: Migawka;
}

interface OdRazu {
  readonly then?: never;
}

interface Zlecanie<D extends Dostep> {
  zlec<W extends object & OdRazu>(polecenie: Zmiana<D>, wynik: (z: Zrobione) => W): Promise<W>;
  zlecIOdczytaj<W extends object & OdRazu>(polecenie: Zmiana<D>, wynik: (z: ZrobioneIOdczytane) => W): Promise<W>;
}

export interface Propozycje {
  daj<T>(klucz: string, policz: () => T): T;
}

export interface Otoczenie<D extends Dostep = Dostep> extends Zlecajacy, Zlecanie<D> {
  okno: OknoOdczytu;
  propozycje: Propozycje;
}

export interface Zrzut {
  typ: string;
  base64: string;
}

type MaZrodlo = z.core.$brand<'silnik'> | z.core.$brand<'dokument'>;

type GolaLiczba<T> = T extends MaZrodlo ? false
  : unknown extends T ? true
    : [T] extends [number] ? true
      : T extends readonly (infer E)[] ? GolaLiczba<E>
        : T extends object ? { [K in keyof T]-?: GolaLiczba<T[K]> }[keyof T]
          : false;

export type LiczbyZeZrodlem<Wy extends z.ZodObject> = true extends GolaLiczba<z.output<Wy>> ? { readonly liczbaBezZrodla: 'Liczbę w wyniku tworzy zmierzona albo zDokumentu z wspolne.ts.' } : unknown;

interface Definicja<D extends Dostep, We extends z.ZodObject, Wy extends z.ZodObject> {
  nazwa: string;
  tytul: string;
  opis: string;
  dostep: D;
  wejscie: We;
  wynik: Wy;
  wykonaj(argumenty: z.output<We>, otoczenie: Otoczenie<D>): Promise<z.output<Wy> | { wynik: z.output<Wy>; zrzut: Zrzut }>;
}

export interface WynikNarzedzia {
  wynik: PolaJson;
  zrzut?: Zrzut;
}

export interface Narzedzie extends Omit<Definicja<Dostep, z.ZodObject, z.ZodObject>, 'wykonaj'> {
  wykonaj(argumenty: Json, otoczenie: Zlecajacy & { okno: Okno; propozycje: Propozycje }): Promise<WynikNarzedzia>;
}

export interface NarzedzieZWynikiem<Wy extends z.ZodObject> extends Narzedzie {
  readonly wynik: Wy;
}

const maZrzut = <T extends object>(w: T | { wynik: T; zrzut: Zrzut }): w is { wynik: T; zrzut: Zrzut } => 'zrzut' in w && 'wynik' in w;

function zlecanie(okno: Okno, dostep: Dostep, { kto, przerwij }: Zlecajacy): Zlecanie<Dostep> & { wykonane(): string | null } {
  const dozwolone: readonly Polecenie['co'][] = DOZWOLONE[dostep];
  let wykonane: string | null = null;

  const zmien = async (polecenie: Polecenie): Promise<Zrobione> => {
    if (!dozwolone.includes(polecenie.co)) throw new Error(`Narzędzie z dostępem ${dostep} wysłało ${polecenie.co}.`);

    const odpowiedz = await okno.wykonaj(polecenie, { kto, przerwij }).catch((cause: unknown) => {
      if (przerwij.aborted) throw cause;
      throw new BladNarzedzia(KOMUNIKATY.nieOdpowiada);
    });

    wykonane = zrobione(odpowiedz);

    return { wersja: wykonane, odpowiedz };
  };

  return {
    wykonane: () => wykonane,
    zlec: async (polecenie, wynik) => wynik(await zmien(polecenie)),
    zlecIOdczytaj: async (polecenie, wynik) => {
      const po = await zmien(polecenie);
      const migawka = await okno.wykonaj({ co: 'migawka', okno: oknoWersji(polecenie.wersja) }, { kto, przerwij });

      if (migawka.stan !== 'migawka' || oknoWersji(migawka.wersja) !== oknoWersji(polecenie.wersja)) throw wykonaneBezWyniku(po.wersja);

      return wynik({ ...po, migawka });
    },
  };
}

export function narzedzie<const D extends Dostep, We extends z.ZodObject, Wy extends z.ZodObject>(d: Definicja<D, We, Wy> & { wynik: LiczbyZeZrodlem<Wy> }): NarzedzieZWynikiem<Wy> {
  return {
    ...d,
    wykonaj: async (argumenty, otoczenie) => {
      const wejscie = d.wejscie.safeParse(argumenty);

      if (!wejscie.success) throw new BladNarzedzia(opisBledow(wejscie.error));
      const { kto, przerwij, okno, propozycje } = otoczenie;
      const { wykonane, ...zlecenia } = zlecanie(okno, d.dostep, { kto, przerwij });

      try {
        const w = await d.wykonaj(wejscie.data, { kto, przerwij, propozycje, okno, ...zlecenia });

        return maZrzut(w) ? { wynik: zPolaJson.parse(d.wynik.parse(w.wynik)), zrzut: w.zrzut } : { wynik: zPolaJson.parse(d.wynik.parse(w)) };
      } catch (cause) {
        const wersja = wykonane();
        throw wersja === null ? cause : wykonaneBezWyniku(wersja);
      }
    },
  };
}

const NAJWIECEJ_BLEDOW = 6;

export function opisBledow({ issues }: z.ZodError): Zdanie {
  const zdania = [...new Set(issues.map((i) => `${i.path.join('.') || 'argumenty'}: ${i.message}`))];
  const pokazane = zdania.slice(0, NAJWIECEJ_BLEDOW).map(cytat);

  return zdania.length > NAJWIECEJ_BLEDOW ? razem(...pokazane, zdanie`I ${zdania.length - NAJWIECEJ_BLEDOW} więcej.`) : razem(...pokazane);
}

export function nowePropozycje(ile = 8): Propozycje {
  const pamiec = new Map<string, unknown>();

  return {
    daj: <T>(klucz: string, policz: () => T): T => {
      if (!pamiec.has(klucz)) pamiec.set(klucz, policz());
      const w = pamiec.get(klucz) as T;
      const [najdawniejsza] = pamiec.keys();

      if (pamiec.size > ile && najdawniejsza !== undefined) pamiec.delete(najdawniejsza);

      return w;
    },
  };
}
