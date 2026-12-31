import type { z } from 'zod';
import { BladNarzedzia, opisBledow } from './typ.ts';

const MOZE_BYC_NULL = new Set(['cotTheta', 'polki', 'przyrostGraniczny']);
const ZAKAZANE = new Set(['__proto__', 'constructor', 'prototype']);

export const jestObiektem = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export const krokiSciezki = (gdzie: string): string[] => {
  const kroki = gdzie.split('.');
  if (kroki.some((k) => k === '' || ZAKAZANE.has(k))) throw new BladNarzedzia(`„${gdzie}” nie jest ścieżką pola.`);
  return kroki;
};

const nazwaElementuListy = (v: unknown, i: number): string => (jestObiektem(v) && typeof v.id === 'string' ? v.id : String(i));

function numerNaLiscie(lista: readonly unknown[], klucz: string): number {
  return lista.findIndex((v, i) => nazwaElementuListy(v, i) === klucz);
}

const coJest = (v: unknown): string => (Array.isArray(v) ? v.map(nazwaElementuListy).join(', ') || 'pusta lista' : jestObiektem(v) ? Object.keys(v).join(', ') || 'żadne' : 'to pojedyncza wartość');

export function odczytaj(v: unknown, kroki: readonly string[]): unknown {
  return kroki.reduce<unknown>((w, k) => (Array.isArray(w) ? w[numerNaLiscie(w, k)] : jestObiektem(w) && Object.hasOwn(w, k) ? w[k] : undefined), v);
}

export interface Surowe {
  readonly surowe: unknown;
}
export const jestSurowe = (v: object): v is Surowe => 'surowe' in v;

export const ustawPole = (v: unknown, kroki: readonly string[], wartosc: unknown): Surowe => ({ surowe: podstaw(v, kroki, wartosc, kroki.join('.')) });

export function przyjmij<T>({ surowe }: Surowe, schemat: z.ZodType<T>): T {
  const w = schemat.safeParse(surowe);
  if (!w.success) throw new BladNarzedzia(`Nic nie zmieniono. ${opisBledow(w.error)}`);
  bezObcychPol(surowe, w.data);
  return w.data;
}

export function bezObcychPol(podane: unknown, przyjete: unknown): void {
  const obce = zgubionePola(podane, przyjete);
  if (obce.length > 0) throw new BladNarzedzia(`Nic nie zmieniono. Nie ma takich pól: ${obce.slice(0, 5).join(', ')}. Pola podaje opis.`);
}

function podstaw(v: unknown, kroki: readonly string[], wartosc: unknown, gdzie: string): unknown {
  const [k, ...dalej] = kroki;
  if (k === undefined) return wartosc;
  if (Array.isArray(v)) {
    const nr = numerNaLiscie(v, k);
    if (nr < 0) throw new BladNarzedzia(`Nie ma „${k}” w „${gdzie}”. Są: ${coJest(v)}.`);
    return v.map((w: unknown, i) => (i === nr ? podstaw(w, dalej, wartosc, gdzie) : w));
  }
  if (!jestObiektem(v)) throw new BladNarzedzia(`Nie ma pola „${k}” w „${gdzie}”: ${coJest(v)}.`);
  if (dalej.length > 0 && !Object.hasOwn(v, k)) throw new BladNarzedzia(`Nie ma pola „${k}” w „${gdzie}”. Są: ${coJest(v)}. Żeby dodać całą grupę pól, ustaw „${gdzie.slice(0, gdzie.indexOf(k) + k.length)}” na obiekt.`);
  if (dalej.length === 0 && wartosc === null && !MOZE_BYC_NULL.has(k)) {
    const { [k]: _, ...bez } = v;
    return bez;
  }
  return { ...v, [k]: podstaw(v[k], dalej, wartosc, gdzie) };
}

export function zgubionePola(podane: unknown, przyjete: unknown, sciezka = ''): string[] {
  if (Array.isArray(podane)) return Array.isArray(przyjete) ? podane.flatMap((v: unknown, i) => zgubionePola(v, przyjete[i], `${sciezka}.${nazwaElementuListy(v, i)}`)) : [sciezka];
  if (!jestObiektem(podane)) return [];
  if (!jestObiektem(przyjete)) return [sciezka];
  return Object.keys(podane).flatMap((k) => (podane[k] === undefined ? [] : Object.hasOwn(przyjete, k) ? zgubionePola(podane[k], przyjete[k], `${sciezka}.${k}`) : [`${sciezka}.${k}`])).map((q) => q.replace(/^\./, ''));
}
