import { zPolaJson, type Json, type PolaJson } from '@strzemie/edycja/json';
import type { z } from 'zod';
import type { Odpowiedz, Okno, Polecenie, Zlecajacy } from './okno.ts';
import { mowPoPolsku } from './polskie-bledy.ts';
import { cytat, razem, zdanie, type Zdanie } from './zdanie.ts';

mowPoPolsku();

export type Dostep = 'odczyt' | 'zapis' | 'otwarcie' | 'widok';

export class BladNarzedzia extends Error {
  readonly zdanie: Zdanie;

  constructor(tresc: Zdanie) {
    super(tresc);
    this.zdanie = tresc;
  }
}

const DOZWOLONE = {
  odczyt: ['migawka', 'zapisane'],
  zapis: ['migawka', 'zapisane', 'zapisz', 'cofnij', 'ponow'],
  otwarcie: ['migawka', 'zapisane', 'otworz', 'otworzZapisany', 'zapiszKopie', 'usunZapisany', 'uloz'],
  widok: ['migawka', 'zapisane', 'ekran', 'pobierz', 'notka'],
} as const satisfies Record<Dostep, readonly Polecenie['co'][]>;

interface OknoZ<Co extends Polecenie['co']> {
  wykonaj(polecenie: Extract<Polecenie, { co: Co }>, zlecajacy: Zlecajacy): Promise<Odpowiedz>;
}

export interface OknoOdczytu {
  wykonaj(polecenie: Extract<Polecenie, { co: (typeof DOZWOLONE)['odczyt'][number] }>, zlecajacy: Zlecajacy): Promise<Odpowiedz>;
}

type OknoDla<D extends Dostep> = OknoZ<(typeof DOZWOLONE)[D][number]>;

function oknoDla<D extends Dostep>(okno: Okno, dostep: D): OknoDla<D> {
  const dozwolone: readonly Polecenie['co'][] = DOZWOLONE[dostep];

  const ograniczone: Okno = { wykonaj: async (p, z) => {
    if (!dozwolone.includes(p.co)) throw new Error(`Narzędzie z dostępem ${dostep} wysłało ${p.co}.`);

    return okno.wykonaj(p, z);
  } };

  return ograniczone;
}

export interface Propozycje {
  daj<T>(klucz: string, policz: () => T): T;
}

export interface Otoczenie<D extends Dostep = Dostep> extends Zlecajacy {
  okno: OknoDla<D>;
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
  wykonaj(argumenty: Json, otoczenie: Omit<Otoczenie, 'okno'> & { okno: Okno }): Promise<WynikNarzedzia>;
}

export interface NarzedzieZWynikiem<Wy extends z.ZodObject> extends Narzedzie {
  readonly wynik: Wy;
}

const maZrzut = <T extends object>(w: T | { wynik: T; zrzut: Zrzut }): w is { wynik: T; zrzut: Zrzut } => 'zrzut' in w && 'wynik' in w;

export function narzedzie<const D extends Dostep, We extends z.ZodObject, Wy extends z.ZodObject>(d: Definicja<D, We, Wy> & { wynik: LiczbyZeZrodlem<Wy> }): NarzedzieZWynikiem<Wy> {
  return {
    ...d,
    wykonaj: async (argumenty, otoczenie) => {
      const wejscie = d.wejscie.safeParse(argumenty);

      if (!wejscie.success) throw new BladNarzedzia(opisBledow(wejscie.error));
      const w = await d.wykonaj(wejscie.data, { ...otoczenie, okno: oknoDla(otoczenie.okno, d.dostep) });

      return maZrzut(w) ? { wynik: zPolaJson.parse(d.wynik.parse(w.wynik)), zrzut: w.zrzut } : { wynik: zPolaJson.parse(d.wynik.parse(w)) };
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
