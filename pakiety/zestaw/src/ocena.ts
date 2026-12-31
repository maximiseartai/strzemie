/** Wynik oceny algorytmów: jeden typ, który zapisuje skrypt i pokazuje aplikacja. Wiersz tabeli = zbiór × metoda × wielkość × wersja. */
import { z } from 'zod';
import { policzMiary, wspolczynnikK, zMiary, type Miary } from './miary.ts';
import { ZBIORY, type IdZbioru, type Zestaw } from './rekord.ts';
import { WIELKOSCI, type Wielkosc } from './umowa.ts';

export const SCHEMAT_OCENY = 'strzemie-ocena/1.0.0';

/** `srodkowa` = dokładnie to, co liczy algorytm. `bezpieczna` = to samo razy k. */
export const WERSJE = ['srodkowa', 'bezpieczna'] as const;
export type Wersja = (typeof WERSJE)[number];

const zProg = z.strictObject({
  mape: z.number().positive(),
  p95: z.number().positive(),
  niebezpieczneOPonad5: z.number().positive(),
  najgorszy: z.number().positive(),
  mapeBezpieczna: z.number().positive(),
});
/** Progi w procentach. `mape` i `p95` dotyczą wersji środkowej, reszta bezpiecznej. */
export const zProgi = z.record(z.enum(WIELKOSCI), zProg);
export type Progi = z.infer<typeof zProgi>;

const zCzas = z.strictObject({
  /** ns na belkę. */
  mediana: z.number(),
  minimum: z.number(),
  /** Rozstęp ćwiartkowy: między 25. a 75. percentylem powtórzeń. */
  rozrzut: z.number(),
  /** Mediana pustej pętli. Czas bliski tej wartości mówi tylko tyle, że algorytm jest szybszy niż pomiar. */
  narzut: z.number().nullable(),
  powtorzenia: z.number().int(),
});
export type Czas = z.infer<typeof zCzas>;

const zMetoda = z.strictObject({
  id: z.string(),
  nazwa: z.string(),
  /** `wzorzec` to dokładny silnik, `gbr` to model drzewiasty liczony tylko w eksperymencie. */
  rodzaj: z.enum(['wzorzec', 'wzor', 'potegowy', 'gbr', 'llm']),
  wielkosci: z.array(z.enum(WIELKOSCI)),
  /** Współczynnik bezpieczeństwa każdej wielkości. */
  k: z.partialRecord(z.enum(WIELKOSCI), z.number()),
  zlozonosc: z.strictObject({ dzialania: z.number().int(), stale: z.number().int(), linie: z.number().int() }).nullable(),
  czas: zCzas.nullable(),
});
export type Metoda = z.infer<typeof zMetoda>;

const zWiersz = z.strictObject({
  zbior: z.enum(ZBIORY),
  metoda: z.string(),
  wielkosc: z.enum(WIELKOSCI),
  wersja: z.enum(WERSJE),
  miary: zMiary,
  /** null = ten zbiór nie ma progu dla tej wersji. */
  spelnia: z.boolean().nullable(),
});
export type WierszOceny = z.infer<typeof zWiersz>;

export const zOcena = z.strictObject({
  schemat: z.literal(SCHEMAT_OCENY),
  silnik: z.string(),
  /** Skrót SHA-256 zamrożonych algorytmów. null = ocena robocza, przed zamrożeniem. */
  zamrozenie: z.string().nullable(),
  zbiory: z.array(z.strictObject({ zbior: z.enum(ZBIORY), liczba: z.number().int(), ziarno: z.number().int(), sha256: z.string() })),
  progi: zProgi,
  metody: z.array(zMetoda),
  wiersze: z.array(zWiersz),
});
export type Ocena = z.infer<typeof zOcena>;

/**
 * Czy wiersz mieści się w progach. Trzy zbiory pytają o co innego:
 * `poza_zakresem`, czy wzór nadal się przydaje (dwa razy większy MAPE i do 1% wyników niebezpiecznych),
 * `trudny`, czy algorytm rozpoznaje inny sposób zniszczenia, więc liczy się tylko bezpieczeństwo,
 * a pozostałe sprawdzają wszystkie progi.
 */
export function spelniaProg(zbior: IdZbioru, wersja: Wersja, m: Miary, p: Progi[Wielkosc]): boolean | null {
  const najgorszyWGranicy = Math.abs(m.najgorszy?.odchylka ?? 0) <= p.najgorszy;
  switch (zbior) {
    case 'poza_zakresem':
      return wersja === 'srodkowa' ? m.mape <= 2 * p.mape
        : m.mape <= 2 * p.mapeBezpieczna && m.niebezpieczneOPonad5 <= Math.max(1, p.niebezpieczneOPonad5);
    case 'trudny':
      return wersja === 'srodkowa' ? null : m.niebezpieczneOPonad5 <= p.niebezpieczneOPonad5 && najgorszyWGranicy;
    case 'kalibracyjny':
    case 'pokazowy':
    case 'sprawdzajacy':
    case 'testowy':
    case 'wlasny':
      return wersja === 'srodkowa' ? m.mape <= p.mape && m.p95 <= p.p95
        : m.mape <= p.mapeBezpieczna && m.niebezpieczneOPonad5 <= p.niebezpieczneOPonad5 && najgorszyWGranicy;
  }
}

/** Szacunki metody dla jednego zbioru: wiersz na belkę, kolumny jak `Metoda.wielkosci`. */
export type Szacunki = readonly (readonly number[])[];

export interface MetodaDoOceny {
  opis: Omit<Metoda, 'k'>;
  /** Liczy szacunki dla dowolnego zestawu, także kalibracyjnego. */
  szacuj(zestaw: Zestaw): Szacunki;
}

export interface DaneOceny {
  zamrozenie: string | null;
  progi: Progi;
  kalibracyjny: Zestaw;
  zbiory: readonly { zestaw: Zestaw; sha256: string }[];
  metody: readonly MetodaDoOceny[];
}

export function ocen({ zamrozenie, progi, kalibracyjny, zbiory, metody }: DaneOceny): Ocena {
  const kolumna = (s: Szacunki, i: number): number[] => s.map((w) => w[i]!);
  const zK = metody.map((m) => {
    const s = m.szacuj(kalibracyjny);
    const k = Object.fromEntries(m.opis.wielkosci.map((w, i) => [w, wspolczynnikK(kalibracyjny.rekordy, w, kolumna(s, i))])) as Metoda['k'];
    return { ...m, opis: { ...m.opis, k } satisfies Metoda };
  });
  const wiersze = zbiory.flatMap(({ zestaw: { rekordy, ...zestaw } }) => zK.flatMap(({ opis, szacuj }) => {
    const s = szacuj({ ...zestaw, rekordy });
    const zbior = rekordy[0]!.zbior;
    return opis.wielkosci.flatMap((wielkosc, i) => WERSJE.map((wersja): WierszOceny => {
      const mnoznik = wersja === 'bezpieczna' ? opis.k[wielkosc]! : 1;
      const miary = policzMiary(rekordy, wielkosc, kolumna(s, i).map((v) => v * mnoznik));
      return { zbior, metoda: opis.id, wielkosc, wersja, miary, spelnia: spelniaProg(zbior, wersja, miary, progi[wielkosc]) };
    }));
  }));
  return zOcena.parse({
    schemat: SCHEMAT_OCENY, silnik: kalibracyjny.silnik, zamrozenie, progi,
    zbiory: zbiory.map(({ zestaw, sha256 }) => ({ zbior: zestaw.rekordy[0]!.zbior, liczba: zestaw.rekordy.length, ziarno: zestaw.ziarno, sha256 })),
    metody: zK.map((m) => m.opis), wiersze,
  });
}
