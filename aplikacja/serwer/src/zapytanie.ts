import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
import { odczytaj, pewne } from '@strzemie/silnik/granica';
import { z } from 'zod';

export interface Zapytanie<Wiersz> {
  jeden(...dane: readonly SQLInputValue[]): Wiersz | null;
  zawszeJeden(...dane: readonly SQLInputValue[]): Wiersz;
  wszystkie(...dane: readonly SQLInputValue[]): Wiersz[];
}

export function zapytanie<Schemat extends z.ZodType>(db: DatabaseSync, sql: string, wiersz: Schemat): Zapytanie<z.output<Schemat>> {
  const q = db.prepare(sql);

  return {
    jeden: (...dane) => pewne(odczytaj(z.union([z.undefined(), wiersz]), q.get(...dane))) ?? null,
    zawszeJeden: (...dane) => pewne(odczytaj(wiersz, q.get(...dane))),
    wszystkie: (...dane) => pewne(odczytaj(z.array(wiersz), q.all(...dane))),
  };
}
