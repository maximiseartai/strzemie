import { jestLista, jestPolami, jestTekstem, type Json, type PolaJson } from '@strzemie/edycja/json';
import type { z } from 'zod';
import { BladNarzedzia, opisBledow } from './typ.ts';
import { cudze, idy, zdanie, type Zdanie } from './zdanie.ts';

const MOZE_BYC_NULL = new Set(['cotTheta', 'polki', 'przyrostGraniczny']);

const ZAKAZANE = new Set(['__proto__', 'constructor', 'prototype']);

export const krokiSciezki = (gdzie: string): string[] => {
  const kroki = gdzie.split('.');

  if (kroki.some((k) => k === '' || ZAKAZANE.has(k))) throw new BladNarzedzia(zdanie`${cudze(gdzie)} nie jest ścieżką pola.`);

  return kroki;
};

export const nazwaElementuListy = (v: Json, i: number): string => (jestPolami(v) && jestTekstem(v.id) ? v.id : String(i));

function numerNaLiscie(lista: readonly Json[], klucz: string): number {
  return lista.findIndex((v, i) => nazwaElementuListy(v, i) === klucz);
}

const coJest = (v: Json): Zdanie => (jestLista(v) ? idy(v.map(nazwaElementuListy)) : jestPolami(v) ? idy(Object.keys(v)) : zdanie`to pojedyncza wartość`);

export interface Surowe {
  readonly surowe: Json;
}

export const jestSurowe = <D extends PolaJson>(v: D | Surowe): v is Surowe => 'surowe' in v;

export const scalone = (stare: Json, nowe: Json): Json => (jestPolami(stare) && jestPolami(nowe) ? { ...stare, ...Object.fromEntries(Object.entries(nowe).map(([k, v]) => [k, scalone(stare[k], v)])) } : nowe);

export const ustawPole = (v: Json, kroki: readonly string[], wartosc: Json): Surowe => ({ surowe: podstaw(v, kroki, wartosc, kroki.join('.')) });

export function przyjmij<T extends Json>({ surowe }: Surowe, schemat: z.ZodType<T>): T {
  const w = schemat.safeParse(surowe);

  if (!w.success) throw new BladNarzedzia(zdanie`Nic nie zmieniono. ${opisBledow(w.error)}`);
  bezObcychPol(surowe, w.data);

  return w.data;
}

export function bezObcychPol(podane: Json, przyjete: Json): void {
  const obce = zgubionePola(podane, przyjete);

  if (obce.length > 0) throw new BladNarzedzia(zdanie`Nic nie zmieniono. Nie ma takich pól: ${idy(obce.slice(0, 5))}. Pola podaje opis.`);
}

function podstaw(v: Json, kroki: readonly string[], wartosc: Json, gdzie: string): Json {
  const [k, ...dalej] = kroki;

  if (k === undefined) return wartosc;

  if (jestLista(v)) {
    const nr = numerNaLiscie(v, k);

    if (nr < 0) throw new BladNarzedzia(zdanie`Nie ma ${cudze(k)} w ${cudze(gdzie)}. Są: ${coJest(v)}.`);

    return v.map((w, i) => (i === nr ? podstaw(w, dalej, wartosc, gdzie) : w));
  }

  if (!jestPolami(v)) throw new BladNarzedzia(zdanie`Nie ma pola ${cudze(k)} w ${cudze(gdzie)}: ${coJest(v)}.`);

  if (dalej.length > 0 && !Object.hasOwn(v, k)) throw new BladNarzedzia(zdanie`Nie ma pola ${cudze(k)} w ${cudze(gdzie)}. Są: ${coJest(v)}. Żeby dodać całą grupę pól, ustaw ${cudze(gdzie.slice(0, gdzie.indexOf(k) + k.length))} na obiekt.`);

  if (dalej.length === 0 && wartosc === null && !MOZE_BYC_NULL.has(k)) {
    const { [k]: _, ...bez } = v;

    return bez;
  }

  return { ...v, [k]: podstaw(v[k], dalej, wartosc, gdzie) };
}

export function zgubionePola(podane: Json, przyjete: Json, sciezka = ''): string[] {
  if (jestLista(podane)) return jestLista(przyjete) ? podane.flatMap((v, i) => zgubionePola(v, przyjete[i], `${sciezka}.${nazwaElementuListy(v, i)}`)) : [sciezka];

  if (!jestPolami(podane)) return [];

  if (!jestPolami(przyjete)) return [sciezka];

  return Object.keys(podane).flatMap((k) => (podane[k] === undefined ? [] : Object.hasOwn(przyjete, k) ? zgubionePola(podane[k], przyjete[k], `${sciezka}.${k}`) : [`${sciezka}.${k}`])).map((q) => q.replace(/^\./, ''));
}
