import { describe, expect, it } from 'vitest';
import { zestawienieZbiorcze, zlozSpis, type GatunekStali, type SpisStali } from '../src/index.ts';
import { prosty } from '../src/wykaz/ksztalt.ts';

const GESTOSC_STALI = 7850;

const prety = (liczba: number, srednica: number, dlugoscMm: number, gatunek: GatunekStali = 'B500SP'): SpisStali => zlozSpis([{ rodzaj: 'pret', srednica, gatunek, ksztalt: prosty(dlugoscMm, srednica), liczba }]);

const masaPretow = (liczba: number, srednica: number, dlugoscMm: number): number => (liczba * Math.PI * (srednica / 2000) ** 2 * dlugoscMm * GESTOSC_STALI) / 1000;

describe('zbiorczy wykaz stali', () => {
  const z = zestawienieZbiorcze([{ sztuk: 5, spis: prety(4, 20, 6000) }, { sztuk: 1, spis: prety(30, 8, 1500) }, { sztuk: 2, spis: prety(3, 20, 5000) }]);

  it('masa z objętości prętów razy liczba sztuk', () => {
    const wzor = [5 * masaPretow(4, 20, 6000), masaPretow(30, 8, 1500), 2 * masaPretow(3, 20, 5000)];
    expect(z.kolumny.map((k) => k.srednica)).toEqual([8, 20]);

    for (const [i, w] of z.wiersze.entries()) expect(Math.abs(w.masa / wzor[i]! - 1)).toBeLessThan(0.01);
    expect(z.masa).toBeCloseTo(z.wiersze.reduce((s, w) => s + w.masa, 0), 6);
    expect(z.masa).toBeCloseTo(z.kolumny.reduce((s, k) => s + k.masa, 0), 6);
  });

  it('średnica, której element nie ma, zostaje pusta, a dwa gatunki stoją osobno', () => {
    expect(z.wiersze.map((w) => w.wKolumnach.map((v) => v !== null))).toEqual([[false, true], [true, false], [false, true]]);
    expect(zestawienieZbiorcze([{ sztuk: 1, spis: prety(1, 12, 1000) }, { sztuk: 1, spis: prety(1, 12, 1000, 'B500B') }]).kolumny).toHaveLength(2);
  });
});
