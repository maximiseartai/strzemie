/** Wczytywanie zapisanego dokumentu. Belka i układ są osobnymi dokumentami, a rozpoznaje je pole `rodzaj`, którego belka nigdy nie miała. */
import { zProjekt, type Projekt } from '@strzemie/silnik';
import { zUklad, type Uklad } from './schemat.ts';

export type Dokument = { rodzaj: 'belka'; projekt: Projekt } | { rodzaj: 'uklad'; uklad: Uklad };

type Surowy = Record<string, unknown>;

/** `MIGRACJE[i]` podnosi układ z wersji i + 1 do i + 2. Pole dodane później jest opcjonalne i migracji nie potrzebuje. */
const MIGRACJE: readonly ((d: Surowy) => Surowy)[] = [];

export const WERSJA_UKLADU = MIGRACJE.length + 1;

const surowy = (json: unknown): json is Surowy => typeof json === 'object' && json !== null && !Array.isArray(json);

/** Rzuca `ZodError`, gdy dokument jest zepsuty, i zwykły błąd, gdy pochodzi z nowszego programu. */
export function wczytajDokument(json: unknown): Dokument {
  if (!surowy(json) || json['rodzaj'] !== 'uklad') return { rodzaj: 'belka', projekt: zProjekt.parse(json) };
  const { wersja } = json;

  if (typeof wersja === 'number' && wersja > WERSJA_UKLADU) throw new Error(`Układ zapisano w nowszej wersji programu (${wersja}). Zaktualizuj Strzemię.`);
  const zmiany = typeof wersja === 'number' && Number.isInteger(wersja) && wersja > 0 ? MIGRACJE.slice(wersja - 1) : [];

  return { rodzaj: 'uklad', uklad: zUklad.parse(zmiany.reduce((d, f) => f(d), json)) };
}
