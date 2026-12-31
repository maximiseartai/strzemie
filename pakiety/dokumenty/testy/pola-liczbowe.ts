import { wymagane } from '@strzemie/silnik/wspolne';
import { zPrzekrojZKlockow, zProjekt } from '@strzemie/silnik';
import { zPowierzchnia } from '@strzemie/powierzchnie';
import { zTeczka } from '@strzemie/strop';
import { zUklad } from '@strzemie/uklady';
import { zJson, type Json } from '@strzemie/edycja/json';
import { odczytajJson } from '@strzemie/silnik/granica';
import { z } from 'zod';

export const DOKUMENTY = { belka: zProjekt, uklad: zUklad, strop: zTeczka, powierzchnia: zPowierzchnia, przekroj: zPrzekrojZKlockow } as const;

export interface PoleLiczbowe {
  sciezka: string;
  od: number | null;
  dokad: number | null;
}

const zLiczba = z.number();

type Schemat = z.core.JSONSchema.JSONSchema;

const jestSchematem = (s: Schemat | boolean | undefined): s is Schemat => s !== undefined && s !== true && s !== false;

const zListy = (s: Schemat | boolean | (Schemat | boolean)[] | undefined): Schemat[] => [s].flat().filter(jestSchematem);

const pierwszaLiczba = (...kandydaci: readonly (number | boolean | undefined)[]): number | null => kandydaci.map((v) => zLiczba.safeParse(v)).find((v) => v.success)?.data ?? null;

export function polaLiczbowe(schemat: z.ZodType): PoleLiczbowe[] {
  const calosc = z.toJSONSchema(schemat, { unrepresentable: 'any' });
  const pola = new Map<string, PoleLiczbowe>();

  const przejdz = (s: Schemat, sciezka: string): void => {
    const wskazany = s.$ref === undefined ? s : wymagane(zListy(calosc.$defs?.[s.$ref.split('/').at(-1) ?? ''])[0], `schemat ${s.$ref}`);

    if (wskazany !== s) return przejdz(wskazany, sciezka);

    for (const wariant of [...(s.anyOf ?? []), ...(s.oneOf ?? []), ...(s.allOf ?? [])].filter(jestSchematem)) przejdz(wariant, sciezka);

    if ((s.type === 'number' || s.type === 'integer') && s.const === undefined && s.enum === undefined) {
      const pole = { sciezka, od: pierwszaLiczba(s.minimum, s.exclusiveMinimum), dokad: pierwszaLiczba(s.maximum, s.exclusiveMaximum) };
      pola.set(JSON.stringify(pole), pole);
    }

    for (const [nazwa, w] of Object.entries(s.properties ?? {})) for (const w0 of zListy(w)) przejdz(w0, `${sciezka}.${nazwa}`);

    for (const w of [...zListy(s.items), ...zListy(s.prefixItems)]) przejdz(w, `${sciezka}[]`);

    for (const w of zListy(s.additionalProperties)) przejdz(w, `${sciezka}{}`);
  };

  przejdz(calosc, '');

  return [...pola.values()];
}

export interface LiczbaWDokumencie {
  sciezka: readonly string[];
  wartosc: number;
}


export function jakoJson(tekst: string): Json {
  const w = odczytajJson(zJson, tekst);

  if (!w.ok) throw new Error(w.powod);

  return w.dane;
}

const zZagniezdzone = z.union([z.array(zJson), z.record(z.string(), zJson)]);

export function liczbyDokumentu(dokument: Json, sciezka: readonly string[] = []): LiczbaWDokumencie[] {
  const liczba = zLiczba.safeParse(dokument);

  if (liczba.success) return [{ sciezka, wartosc: liczba.data }];
  const wewnatrz = zZagniezdzone.safeParse(dokument);

  return wewnatrz.success ? Object.entries(wewnatrz.data).flatMap(([k, v]) => liczbyDokumentu(v, [...sciezka, k])) : [];
}

export function zPodmieniona(dokument: Json, [k, ...dalej]: readonly string[], wartosc: number): Json {
  if (k === undefined) return wartosc;
  const poziom = zZagniezdzone.parse(dokument);
  const podmien = (klucz: string, v: Json): Json => (klucz === k ? zPodmieniona(v, dalej, wartosc) : v);

  return Array.isArray(poziom) ? poziom.map((v, i) => podmien(String(i), v)) : Object.fromEntries(Object.entries(poziom).map(([klucz, v]) => [klucz, podmien(klucz, v)]));
}
