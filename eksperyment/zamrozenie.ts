/** Zawartość `zamrozenie.json`. Zapisuje ją `zamroz.ts`, a czyta `test-koncowy.ts`. */
import { z } from 'zod';
import { WARIANTY, WIELKOSCI } from '@strzemie/zestaw';
import { zAutor, zSkroty, zWynikProby } from './wspolne.ts';

export const zZamrozenie = z.strictObject({
  data: z.string(),
  silnik: z.string(),
  skroty: zSkroty,
  /** Najwyżej jeden na wariant. Brak wariantu znaczy, że żadna próba nie dała działającego kodu. */
  algorytmy: z.array(z.strictObject({
    wariant: z.enum(WARIANTY),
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
    wariant: z.enum(WARIANTY), proba: z.number().int(), runda: z.number().int(), autor: zAutor, kara: z.number().nullable(), wynik: zWynikProby,
  })),
});
export type Zamrozenie = z.infer<typeof zZamrozenie>;
