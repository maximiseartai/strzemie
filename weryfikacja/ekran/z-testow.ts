/**
 * Obliczenia przykładów z książek stoją w testach silnika, prywatnie. Żeby ekran pokazywał te same porównania, które pilnują silnika,
 * a nie ich kopię, wczytujemy same pliki testów: `vitest` zastępuje tu pusta atrapa, a potrzebne stałe dopisujemy do eksportu.
 * Zmiana nazwy stałej w teście kończy się błędem przy wczytaniu, a nie brakiem danych.
 */
import { registerHooks, type ModuleSource } from 'node:module';

const ATRAPA = 'data:text/javascript,const f=new Proxy(()=>f,{get:()=>f});export{f as describe,f as it,f as expect}';
const TESTY = new URL('../../pakiety/silnik/testy/', import.meta.url);

const jakoTekst = (zrodlo: ModuleSource): string => (zrodlo instanceof ArrayBuffer || ArrayBuffer.isView(zrodlo) ? new TextDecoder().decode(zrodlo) : zrodlo);

/** Wczytuje plik testu i zwraca jego prywatne stałe i funkcje o podanych nazwach. */
export async function zTestu<T>(plik: string, nazwy: readonly (keyof T & string)[]): Promise<T> {
  const adres = new URL(plik, TESTY).href;
  const haki = registerHooks({
    resolve: (nazwa, kontekst, dalej) => (nazwa === 'vitest' ? { url: ATRAPA, shortCircuit: true } : dalej(nazwa, kontekst)),
    load(url, kontekst, dalej) {
      const wynik = dalej(url, kontekst);

      return url.split('?')[0] === adres && wynik.source ? { ...wynik, source: `${jakoTekst(wynik.source)}\nexport { ${nazwy.join(', ')} };` } : wynik;
    },
  });
  try {
    return await import(adres) as T;
  } finally {
    haki.deregister();
  }
}
