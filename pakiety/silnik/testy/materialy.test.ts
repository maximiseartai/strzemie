import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { betonKlasy, betonZeSredniej, GATUNKI_STALI, KLASY_BETONU, STALE, type KlasaBetonu } from '../src/index.ts';

const dane = (plik: string) => JSON.parse(readFileSync(new URL(`../../../research/dane/${plik}`, import.meta.url), 'utf8'));

describe('beton wg tablicy 3.1', () => {
  const klasy: { klasa: KlasaBetonu; tablica_3_1: Record<string, number> }[] = dane('beton.json').klasy;

  it('obejmuje wszystkie klasy z normy', () => {
    expect(klasy.map((k) => k.klasa)).toEqual([...KLASY_BETONU]);
  });

  it.each(klasy)('$klasa zgadza się z zaokrągleniem w tablicy', ({ klasa, tablica_3_1: t }) => {
    const b = betonKlasy(klasa);
    expect(Math.abs(b.fctm - t['fctm']!)).toBeLessThanOrEqual(0.051);
    // Norma liczy fctk z zaokrąglonego fctm i zaokrągla drugi raz: 0,7 · 0,05 + 0,05.
    expect(Math.abs(b.fctk005 - t['fctk_005']!)).toBeLessThanOrEqual(0.085);
    expect(Math.abs(b.Ecm - t['Ecm']!)).toBeLessThanOrEqual(600);
    for (const [nasze, klucz] of [
      [b.epsC1, 'eps_c1'], [b.epsCu1, 'eps_cu1'], [b.epsC2, 'eps_c2'], [b.epsCu2, 'eps_cu2'], [b.epsC3, 'eps_c3'], [b.epsCu3, 'eps_cu3'],
    ] as const) {
      expect(Math.abs(nasze * 1000 - t[klucz]!)).toBeLessThanOrEqual(0.051);
    }
    expect(Math.abs(b.n - t['n']!)).toBeLessThanOrEqual(0.051);
    expect(b.epsC2).toBeLessThanOrEqual(b.epsCu2);
  });
});

describe('beton o zmierzonej wytrzymałości', () => {
  it('przy fcm klasy daje własności tej klasy', () => {
    for (const klasa of KLASY_BETONU) {
      const { klasa: _, fckCube: __, ...oczekiwane } = betonKlasy(klasa);
      const beton = betonZeSredniej(oczekiwane.fcm);
      expect(beton.klasa).toBeNull();
      for (const [nazwa, wartosc] of Object.entries(oczekiwane)) expect(beton[nazwa as keyof typeof oczekiwane], `${klasa} ${nazwa}`).toBeCloseTo(wartosc, 9);
    }
  });

  it('działa dla każdego betonu z laboratorium, od 6 do 130 MPa, a mocniejszy jest mocniejszy pod każdym względem', () => {
    const betony = Array.from({ length: 125 }, (_, i) => betonZeSredniej(6 + i));
    betony.slice(1).forEach((b, i) => {
      for (const pole of ['fck', 'fctm', 'Ecm'] as const) expect(b[pole], `fcm = ${b.fcm}, ${pole}`).toBeGreaterThan(betony[i]![pole]);
    });
    expect(betony[0]!.fck).toBeGreaterThan(0);
  });
});

describe('stal', () => {
  it('ma te same gatunki i wartości co tablica z badań', () => {
    const gatunki: { gatunek: keyof typeof STALE; fyk: number; k: number; eps_uk_proc: number; powierzchnia: string; okres: string }[] = dane('stal.json').gatunki;
    expect(gatunki.map((g) => g.gatunek).sort()).toEqual([...GATUNKI_STALI].sort());
    for (const g of gatunki) {
      const s = STALE[g.gatunek];
      expect(s.fyk).toBe(g.fyk);
      expect(s.k).toBeCloseTo(g.k, 2);
      expect(s.epsUk * 100).toBeCloseTo(g.eps_uk_proc, 6);
      expect([s.zebrowana, s.dawna]).toEqual([g.powierzchnia === 'żebrowana', g.okres === 'historyczny']);
    }
  });
});
