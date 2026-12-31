/**
 * Wszystko, co program zapisuje w bazie, w przeglądarce, w pliku i w linku. Dokument rozpoznaje się po polu `rodzaj`, którego belka nigdy nie miała,
 * więc belki zapisane kiedyś otwierają się bez zmian. Nowy rodzaj to jeden wpis w `RODZAJE`.
 */
import type { Projekt } from '@strzemie/silnik';
import { zPowierzchnia, type Powierzchnia } from '@strzemie/powierzchnie';
import { odczytajJson, pewne } from '@strzemie/silnik/granica';
import { wczytajDokument as wczytajStrop, type Teczka } from '@strzemie/strop';
import { poprawStaryUklad, wczytajDokument, type Uklad, type Zapisane } from '@strzemie/uklady';
import { z } from 'zod';

export function wczytajUklad(json: unknown): Uklad {
  const d = wczytajDokument(json);

  if (d.rodzaj !== 'uklad') throw new Error('To nie jest konstrukcja z prętów.');

  return d.uklad;
}

function wczytajTeczke(json: unknown): Teczka {
  const d = wczytajStrop(json);

  if (d.rodzaj !== 'teczka') throw new Error('To nie jest strop.');

  return d.teczka;
}

const WERSJA_POWIERZCHNI = 1;

const zNowszaPowierzchnia = z.looseObject({ wersja: z.number().gt(WERSJA_POWIERZCHNI) });

function wczytajPowierzchnie(json: unknown): Powierzchnia {
  const nowsza = zNowszaPowierzchnia.safeParse(json);

  if (nowsza.success) throw new Error(`Ścianę albo płytę zapisano w nowszej wersji programu (${nowsza.data.wersja}). Zaktualizuj Strzemię.`);

  return zPowierzchnia.parse(json);
}

const RODZAJE = {
  uklad: wczytajUklad,
  teczka: wczytajTeczke,
  powierzchnia: wczytajPowierzchnie,
} satisfies Record<string, (json: unknown) => unknown>;

/** Wartość pola `rodzaj`. Belka go nie ma. */
export type Rodzaj = keyof typeof RODZAJE;

export type Tresc = Projekt | ReturnType<(typeof RODZAJE)[Rodzaj]>;

const Z_NOWSZEGO_PROGRAMU = 'Ten projekt jest z nowszej wersji programu i ma w sobie coś, czego ta jeszcze nie zna. Zaktualizuj Strzemię.';

type Json = z.core.util.JSONType;

const zNazwa = z.string().min(1);

const zNazwany = z.looseObject({ rodzaj: zNazwa });

const jestZnany = (rodzaj: string): rodzaj is Rodzaj => Object.hasOwn(RODZAJE, rodzaj);

const zPola = z.record(z.string(), z.json());

const wGlab = (w: Json | undefined, klucz: PropertyKey): Json | undefined => (Array.isArray(w) ? w[Number(klucz)] : zPola.safeParse(w).data?.[String(klucz)]);

const wMiejscu = (json: Json, sciezka: readonly PropertyKey[]): Json | undefined => sciezka.reduce(wGlab, json);

const maNieznanyRodzaj = (json: Json, { issues }: z.ZodError): boolean =>
  issues.some((i) => i.code === 'invalid_union' && i.errors.length === 0 && zNazwa.safeParse(wMiejscu(json, i.path)).success);

/** `ZodError`, gdy dokument jest zepsuty, a zwykły błąd ze zdaniem dla człowieka, gdy pochodzi z nowszego programu. */
export function wczytajTresc(json: unknown): Tresc {
  const nazwany = zNazwany.safeParse(json);
  const rodzaj = nazwany.success ? nazwany.data.rodzaj : null;

  if (rodzaj !== null && !jestZnany(rodzaj)) throw new Error(Z_NOWSZEGO_PROGRAMU);

  try {
    if (rodzaj !== null) return RODZAJE[rodzaj](json);
    const d = wczytajDokument(json);

    return d.rodzaj === 'uklad' ? d.uklad : d.projekt;
  } catch (e) {
    throw e instanceof z.ZodError && maNieznanyRodzaj(z.json().catch(null).parse(json), e) ? new Error(Z_NOWSZEGO_PROGRAMU, { cause: e }) : e;
  }
}

export interface OtwartaTresc {
  readonly tresc: Tresc;
  readonly zmiany: readonly string[];
}

export function otworzZapisana(json: Zapisane): OtwartaTresc {
  const nazwany = zNazwany.safeParse(json);
  const poprawiony = nazwany.success && nazwany.data.rodzaj === 'uklad' ? poprawStaryUklad(json) : null;

  return { tresc: wczytajTresc(poprawiony?.uklad ?? json), zmiany: poprawiony?.zmiany ?? [] };
}

export const otworzZapisanaZTekstu = (tekst: string): OtwartaTresc => otworzZapisana(pewne(odczytajJson(z.json(), tekst)));

export const taSamaTresc = (a: Tresc, b: Tresc): boolean => JSON.stringify(wczytajTresc(a)) === JSON.stringify(wczytajTresc(b));

export { NAJWIECEJ_PRZODKOW, dopiszRownowazna, ocenZapis, zIdProjektu, zPochodzenieAlboBrak, polaczPochodzenie, zPochodzenie, type Pochodzenie } from './pochodzenie.ts';
