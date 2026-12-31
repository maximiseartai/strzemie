import { zPolaJson, type Json } from '@strzemie/edycja/json';
import { z } from 'zod';
import { dobierz } from '../src/narzedzia/dobierz.ts';
import { dokument } from '../src/narzedzia/dokument.ts';
import { ekran } from '../src/narzedzia/ekran.ts';
import { oddaj } from '../src/narzedzia/oddaj.ts';
import { opis } from '../src/narzedzia/opis.ts';
import { policz } from '../src/narzedzia/policz.ts';
import { stan } from '../src/narzedzia/stan.ts';
import { zadanie } from '../src/narzedzia/zadanie.ts';
import { zmien } from '../src/narzedzia/zmien.ts';

export const PO_NAZWIE = { stan, opis, zmien, policz, dobierz, dokument, oddaj, zadanie, ekran };

export type Nazwa = keyof typeof PO_NAZWIE;

export type Wynik<N extends Nazwa> = z.output<(typeof PO_NAZWIE)[N]['wynik']>;

export const odczytajWynik = <N extends Nazwa>(nazwa: N, surowy: Json): Wynik<N> => PO_NAZWIE[nazwa].wynik.parse(surowy) as Wynik<N>;

const zZKlienta = z.object({
  structuredContent: zPolaJson.optional(),
  isError: z.boolean().default(false),
  content: z.array(z.object({ text: z.string().optional(), data: z.string().optional() })).default([]),
});

export type OdKlienta = z.output<typeof zZKlienta>;

export const odKlienta = (odpowiedz: Json): OdKlienta => zZKlienta.parse(odpowiedz);
