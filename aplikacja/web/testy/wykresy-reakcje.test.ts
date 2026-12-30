import { expect, it } from 'vitest';
import { RODZAJE_PODPOR, analizuj, nowyProjekt, type Obciazenie, type Podpora, type Projekt } from '@strzemie/silnik';
import { reakcjePodpor, skladoweReakcji, stanReakcji } from '../src/wykresy/reakcje.ts';
import { daneNajwiekszegoUgiecia } from '../src/wykresy/serie.ts';

const podpora = (id: string, x: number, z: Partial<Podpora> = {}): Podpora => ({ id, x, wiezy: RODZAJE_PODPOR.przegubowaPrzesuwna.wiezy, blokujeSkrecanie: true, szerokosc: 250, osiadanie: 0, ...z });
const q = (dzialanie: 'G' | 'A', wartosc: number, L: number): Obciazenie => ({ id: dzialanie, nazwa: dzialanie, dzialanie, rodzaj: 'liniowe', x1: 0, x2: L, q1: wartosc, q2: wartosc, mimosrod: 0 });
const belka = (L: number, podpory: Podpora[], obciazenia: Obciazenie[]): Projekt => ({
  ...nowyProjekt(), ciezarWlasny: false, belka: { dlugosc: L, podpory }, obciazenia,
  zbrojenie: { ...nowyProjekt().zbrojenie, prety: (['dol', 'gora'] as const).map((polozenie) => ({ id: polozenie, polozenie, warstwa: 1, liczba: 4, srednica: 20, odX: 0, doX: L })) },
});
const analiza = (p: Projekt) => {
  const wynik = analizuj(p);
  if (!wynik.ok) throw new Error('Belka z testu ma się dać policzyć.');
  return wynik.analiza;
};

it('podaje najmniejszą i największą reakcję obliczeniową', () => {
  const p = belka(6, [podpora('A', 0), podpora('B', 6)], [q('G', 10, 6), q('A', 10, 6)]);
  const [a] = reakcjePodpor(p, analiza(p), stanReakcji('teraz'));
  // 6.10b: (0,85 · 1,35 · 10 + 1,5 · 10) · 3 = 79,4 kN. Najmniej: samo stałe ze współczynnikiem 1, czyli 30 kN.
  expect(a!.zakres.Rmax).toBeCloseTo((0.85 * 1.35 * 10 + 1.5 * 10) * 3, 6);
  expect(a!.zakres.Rmin).toBeCloseTo(30, 6);
  expect(a).toMatchObject({ przytrzymaj: 0, odrywaSie: false });
});

/** Belka 2 + 6 m, obciążone tylko długie przęsło. Równanie trzech momentów: M_B = −q·6³ / (8·(2 + 6)), a R_A = M_B / 2. */
const unoszona = (kotwa?: number): Projekt => belka(8, [podpora('A', 0, kotwa === undefined ? {} : { kotwa }), podpora('B', 2), podpora('C', 8)], [{ ...q('A', 10, 8), x1: 2 } as Obciazenie]);
const SILA = (1.5 * 10 * 6 ** 3) / (8 * 8) / 2;

it('mówi, jaką siłą przytrzymać podporę, od której belka się odrywa', () => {
  const [a, b] = reakcjePodpor(unoszona(), analiza(unoszona()), 'sgn');
  expect(a!.przytrzymaj).toBeCloseTo(SILA, 6);
  expect([a!.odrywaSie, b!.odrywaSie]).toEqual([true, false]);
});

it('kotwa o dostatecznej sile zamyka sprawę, a za słaba nie', () => {
  const odrywaSie = (kN: number) => reakcjePodpor(unoszona(kN), analiza(unoszona(kN)), 'sgn')[0]!.odrywaSie;
  expect([odrywaSie(Math.ceil(SILA)), odrywaSie(Math.floor(SILA))]).toEqual([false, true]);
});

it('utwierdzenie trzyma belkę w górę, więc nic się od niego nie odrywa, i ma moment', () => {
  const p = belka(8, [podpora('A', 0, { wiezy: RODZAJE_PODPOR.utwierdzenie.wiezy }), podpora('B', 2), podpora('C', 8)], [{ ...q('A', 10, 8), x1: 2 } as Obciazenie]);
  const [a] = reakcjePodpor(p, analiza(p), 'sgn');
  expect(a!.zakres.Rmin).toBeLessThan(0);
  expect(a).toMatchObject({ przytrzymaj: 0, odrywaSie: false });
  expect(skladoweReakcji(a!.zakres).map((s) => s.klucz)).toEqual(['R', 'M']);
});

it('wykres największego ugięcia zgadza się z warunkami w każdym przęśle belki ciągłej', () => {
  const p = belka(18, [0, 6, 12, 18].map((x, i) => podpora('ABCD'[i]!, x)), [q('G', 8, 18), q('A', 20, 18)]);
  const wynik = analiza(p);
  const { x, max } = daneNajwiekszegoUgiecia(wynik);
  for (const [nr, od] of [[1, 0], [2, 6], [3, 12]] as const) {
    const wPrzesle = Math.max(...Array.from(x, (v, i) => (v >= od && v <= od + 6 ? max[i]! : 0)));
    expect(wPrzesle).toBeCloseTo(wynik.sprawdzenia.find((s) => s.id === `sgu-ugiecie-${nr}`)!.wartosc, 6);
  }
});
