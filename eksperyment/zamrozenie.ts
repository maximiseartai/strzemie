/** Zawartość `zamrozenie.json`. Zapisuje ją `zamroz.ts`, a czyta `test-koncowy.ts`. */
import { join } from 'node:path';
import { z } from 'zod';
import { WIELKOSCI } from '@strzemie/zestaw';
import { czytaj, plik, przerwij, sha256, wczytajPlan, zAutor, zSkroty, zWynikProby, type Plan } from './wspolne.ts';

export const zZamrozenie = z.strictObject({
  data: z.string(),
  silnik: z.string(),
  skroty: zSkroty,
  /** Najwyżej jeden na wariant. Brak wariantu znaczy, że żadna próba nie dała działającego kodu. */
  algorytmy: z.array(z.strictObject({
    wariant: z.string(),
    proba: z.number().int(),
    runda: z.number().int(),
    kara: z.number(),
    autor: zAutor,
    kod: z.string(),
    kodSha256: z.string(),
    k: z.record(z.enum(WIELKOSCI), z.number()),
  })),
  /** Wszystkie próby, także nieudane. */
  proby: z.array(z.strictObject({
    wariant: z.string(), proba: z.number().int(), runda: z.number().int(), autor: zAutor, kara: z.number().nullable(), wynik: zWynikProby,
  })),
});
export type Zamrozenie = z.infer<typeof zZamrozenie>;

export interface Odniesienie {
  /** Plik w katalogu zamkniętego eksperymentu. */
  plik: (...czesci: string[]) => string;
  zamrozenie: Zamrozenie;
}

/** Zamknięty eksperyment, z którym porównujemy. Jego plan i kod muszą być te same co przy zamrożeniu. */
export function wczytajOdniesienie({ katalog, zamrozenie }: NonNullable<Plan['odniesienie']>): Odniesienie {
  const zKatalogu = (...czesci: string[]): string => join(plik(katalog), ...czesci);
  const tekst = czytaj(zKatalogu('zamrozenie.json'));
  if (sha256(tekst) !== zamrozenie) przerwij('Kod, z którym porównujemy, jest inny niż w planie.');
  const zamrozony = zZamrozenie.parse(JSON.parse(tekst));
  if (wczytajPlan(plik(katalog)).sha256 !== zamrozony.skroty.plan) przerwij('Plan zamkniętego eksperymentu zmienił się po zamrożeniu.');
  return { plik: zKatalogu, zamrozenie: zamrozony };
}
