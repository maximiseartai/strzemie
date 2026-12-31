/**
 * Dwa zapisy tego samego rachunku: litery i kolejność z większości podręczników albo z ćwiczeń w Poznaniu. Zapis działa na gotowych krokach
 * silnika, więc zmienia litery i miejsce kroku, a nigdy liczbę. To ustawienie widoku: pamięta je przeglądarka, a nie projekt.
 */
import { create } from 'zustand';
import type { Krok } from '@strzemie/silnik';
import { odczytaj } from '@strzemie/silnik/granica';
import { z } from 'zod';

export type Zapis = 'mi' | 'a0';

/** Litery silnika i ich odpowiedniki z ćwiczeń, w LaTeX-u. */
export const LITERY: Readonly<Record<string, string>> = {
  [String.raw`\mu_{eff}`]: 'A_0', [String.raw`\mu_{eff,lim}`]: 'A_{0,lim}', M_f: 'M_{Rd,hf}', M_1: 'M_{Rd,1}', M_2: String.raw`\Delta M_{Ed}`, 'M_{lim}': 'M_{Rd,lim}',
  [String.raw`\Delta M`]: String.raw`\Delta M_{Ed}`, 'V_{Ed,d}': 'V_{Ed}^{*}', [String.raw`\nu`]: String.raw`\nu_1`,
};
/** W teowniku moment dla środnika też jest różnicą, więc następna dostaje numer. */
const DRUGA_ROZNICA = String.raw`\Delta M_{Ed,2}`;

const NAZWY: Readonly<Record<string, string>> = { 'Mi, względny moment': 'A zero, względny moment', 'Graniczne mi': 'Graniczne A zero' };

/** Krok, który na ćwiczeniach stoi zaraz za innym. Przestawia się je po kolei. */
const KOLEJNOSC: readonly (readonly [krok: string, za: string])[] = [
  [String.raw`\xi_{eff,lim}`, 'd'], ['A_{s,min}', String.raw`\rho`], ['b_{potrz}', 'A_{s,max}'],
  [String.raw`\rho_w`, 's_{prov}'], [String.raw`\rho_{w,min}`, String.raw`\rho_w`], ['l_w', String.raw`\rho_{w,min}`], ['s_2', 'l_w'],
];

const doWzorca = (litera: string): string => `${litera.replace(/[\\{}^]/g, String.raw`\$&`)}(?![A-Za-z0-9_{])`;
const WZORZEC = new RegExp(Object.keys(LITERY).sort((a, b) => b.length - a.length).map(doWzorca).join('|'), 'g');

/** Te same kroki w wybranym zapisie. */
export function wZapisie(kroki: readonly Krok[], zapis: Zapis): readonly Krok[] {
  if (zapis === 'mi') return kroki;
  const dwieRoznice = kroki.some((k) => k.symbol === 'M_2');
  const zamien = (tex: string) => tex.replace(WZORZEC, (litera) => (dwieRoznice && litera === String.raw`\Delta M` ? DRUGA_ROZNICA : LITERY[litera]!));
  const wynik = [...kroki];
  for (const [krok, za] of KOLEJNOSC) {
    const [skad, dokad] = [krok, za].map((symbol) => wynik.findLastIndex((k) => k.symbol === symbol)) as [number, number];
    if (skad < 0 || dokad < 0) continue;
    const [przenoszony] = wynik.splice(skad, 1);
    wynik.splice(dokad + (skad > dokad ? 1 : 0), 0, przenoszony!);
  }
  return wynik.map((k) => ({ ...k, symbol: zamien(k.symbol), wzor: zamien(k.wzor), ...(k.nazwa && { nazwa: NAZWY[k.nazwa] ?? k.nazwa }) }));
}

const KLUCZ = 'strzemie-zapis';

const zZapis = z.enum(['mi', 'a0']);

/** Uszkodzony zapis i brak dostępu do pamięci dają zapis z podręczników. */
function zapamietany(): Zapis {
  try {
    const zapis = odczytaj(zZapis, globalThis.localStorage.getItem(KLUCZ));

    return zapis.ok ? zapis.dane : 'mi';
  } catch {
    return 'mi';
  }
}

export const useZapis = create<{ zapis: Zapis }>(() => ({ zapis: zapamietany() }));

export function ustawZapis(zapis: Zapis): void {
  useZapis.setState({ zapis });
  try {
    globalThis.localStorage?.setItem(KLUCZ, zapis);
  } catch {
    // Zablokowana pamięć przeglądarki. Zapis działa do zamknięcia karty.
  }
}
