/**
 * Wszystko, co program zapisuje w bazie, w przeglądarce, w pliku i w linku. Dokument rozpoznaje się po polu `rodzaj`, którego belka nigdy nie miała,
 * więc belki zapisane kiedyś otwierają się bez zmian. Nowy rodzaj to jeden wpis w `RODZAJE`.
 */
import type { Projekt } from '@strzemie/silnik';
import { zPowierzchnia, type Powierzchnia } from '@strzemie/powierzchnie';
import { wczytajDokument as wczytajStrop, type Teczka } from '@strzemie/strop';
import { wczytajDokument, type Uklad } from '@strzemie/uklady';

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

function wczytajPowierzchnie(json: unknown): Powierzchnia {
  const { wersja } = json as { wersja?: unknown };

  if (typeof wersja === 'number' && wersja > WERSJA_POWIERZCHNI) throw new Error(`Ścianę albo płytę zapisano w nowszej wersji programu (${wersja}). Zaktualizuj Strzemię.`);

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

/** `ZodError`, gdy dokument jest zepsuty, a zwykły błąd ze zdaniem dla człowieka, gdy pochodzi z nowszego programu. */
export function wczytajTresc(json: unknown): Tresc {
  const rodzaj = typeof json === 'object' && json !== null && 'rodzaj' in json ? json.rodzaj : null;

  if (typeof rodzaj === 'string' && Object.hasOwn(RODZAJE, rodzaj)) return RODZAJE[rodzaj as Rodzaj](json);
  const d = wczytajDokument(json);

  return d.rodzaj === 'uklad' ? d.uklad : d.projekt;
}
