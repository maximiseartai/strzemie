import { z } from 'zod';

export type Json = string | number | boolean | null | undefined | readonly Json[] | PolaJson;

export interface PolaJson {
  readonly [klucz: string]: Json;
}

const zPola = z.record(z.string(), z.custom<Json>());

const zLista = z.array(z.custom<Json>());

const zLiczba = z.number();

const zTekst = z.string();

export const jestPolami = (v: Json): v is PolaJson => zPola.safeParse(v).success;

export const jestLista = (v: Json): v is readonly Json[] => zLista.safeParse(v).success;

export const jestLiczba = (v: Json): v is number => zLiczba.safeParse(v).success;

export const jestTekstem = (v: Json): v is string => zTekst.safeParse(v).success;

export const zJson = z.unknown().pipe(z.custom<Json>());

export const zPolaJson = z.record(z.string(), z.unknown()).pipe(z.custom<PolaJson>());
