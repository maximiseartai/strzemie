/**
 * Czy miarka odróżnia lepszy model od gorszego. Bierze punkt wyjścia i psuje go albo poprawia o znaną wielkość.
 *
 *   npx tsx weryfikacja/laboratorium/miarka/czulosc.ts
 *
 * Kod wyjścia 1 = miarka nie zauważyła zmiany, którą powinna, albo zauważyła taką, której nie ma.
 */
import { readFileSync } from 'node:fs';
import { z } from 'zod';
import { GRUPY, ID_GRUP, wczytajBelki, type Belka } from './dane.ts';
import { losowe, ocen, porownaj, srednia, type Werdykt } from './ocena.ts';

const punkt = z.record(z.string(), z.number()).parse(JSON.parse(readFileSync(new URL('punkt-wyjscia.json', import.meta.url), 'utf8')));
const { belki } = wczytajBelki();

/** Liczba o rozkładzie normalnym z dwóch równomiernych (Box-Muller). */
const normalna = (los: () => number): number => Math.sqrt(-2 * Math.log(1 - los())) * Math.cos(2 * Math.PI * los());

interface Proba {
  nazwa: string;
  /** null = zależy od rodzaju zniszczenia, więc tylko pokazujemy. */
  oczekiwany: Werdykt | null;
  zmien(stosunki: readonly number[], swoje: readonly Belka[]): number[];
}

const PROBY: Proba[] = [
  { nazwa: 'ten sam model', oczekiwany: 'bez różnicy', zmien: (s) => [...s] },
  { nazwa: 'ten sam model, inne zaokrąglenie', oczekiwany: 'bez różnicy', zmien: (s) => s.map((v) => v + 5e-6) },
  { nazwa: 'zepsuty: przypadkowy błąd 15%', oczekiwany: 'gorzej', zmien: (s) => { const los = losowe(3); return s.map((v) => v * Math.exp(0.15 * normalna(los))); } },
  // W tę samą stronę, w którą model już się myli. W drugą taka zmiana mogłaby go poprawić.
  { nazwa: 'zepsuty: przesunięcie większe o 25%', oczekiwany: 'gorzej', zmien: (s) => s.map((v) => (srednia(s) > 1 ? v * 1.25 : v / 1.25)) },
  { nazwa: 'zepsuty: bez wpływu wysokości', oczekiwany: null, zmien: (s, b) => s.map((v, i) => v * ((b[i]!.badanie.d ?? b[i]!.badanie.h!) / 300) ** 0.25) },
  { nazwa: 'lepszy: błąd mniejszy o jedną czwartą', oczekiwany: 'lepiej', zmien: (s) => s.map((v) => v ** 0.75) },
  { nazwa: 'lepszy: błąd mniejszy o połowę', oczekiwany: 'lepiej', zmien: (s) => s.map((v) => v ** 0.5) },
  {
    nazwa: 'jedna stała, dobrana bez ocenianej części', oczekiwany: null,
    zmien: (s, b) => s.map((v, i) => v / Math.exp(srednia(s.filter((_, k) => b[k]!.czesc !== b[i]!.czesc).map(Math.log)))),
  },
];

const proc = (v: number): string => `${(100 * v).toFixed(1).replace('.', ',')}%`;
let zle = 0;
for (const g of ID_GRUP) {
  const swoje = belki.filter((b) => b.grupa === g);
  const przed = swoje.map((b) => punkt[b.badanie.id]!);
  const laboratoria = swoje.map((b) => b.laboratorium);
  console.log(`${GRUPY[g]}, dziś ${proc(ocen(przed).blad)}`);
  for (const p of PROBY) {
    const po = p.zmien(przed, swoje);
    const w = porownaj(przed, po, laboratoria);
    const dobrze = p.oczekiwany === null || p.oczekiwany === w.werdykt;
    if (!dobrze) zle++;
    console.log(`  ${p.nazwa.padEnd(44)}${proc(ocen(po).blad).padStart(7)}  ${w.werdykt.padEnd(12)}${p.oczekiwany === null ? '' : dobrze ? 'jak trzeba' : `ŹLE, miało być: ${p.oczekiwany}`}`);
  }
}
process.exitCode = zle > 0 ? 1 : 0;
