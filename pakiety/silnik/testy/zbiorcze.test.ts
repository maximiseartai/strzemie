import { describe, expect, it } from 'vitest';
import { zestawienieZbiorcze, zlozSpis, type GatunekStali, type SpisStali } from '../src/index.ts';
import { prosty } from '../src/wykaz/ksztalt.ts';

const GESTOSC_STALI = 7850;

interface Prety {
  readonly liczba: number;
  readonly srednica: number;
  readonly dlugoscMm: number;
}

const prety = ({ liczba, srednica, dlugoscMm }: Prety, gatunek: GatunekStali = 'B500SP'): SpisStali => zlozSpis([{ rodzaj: 'pret', srednica, gatunek, ksztalt: prosty(dlugoscMm, srednica), liczba }]);

const masaPretow = ({ liczba, srednica, dlugoscMm }: Prety): number => (liczba * Math.PI * (srednica / 2000) ** 2 * dlugoscMm * GESTOSC_STALI) / 1000;

const ZEBRO: Prety = { liczba: 4, srednica: 20, dlugoscMm: 6000 };

const PLYTA: Prety = { liczba: 30, srednica: 8, dlugoscMm: 1500 };

const PODCIAG: Prety = { liczba: 3, srednica: 20, dlugoscMm: 5000 };

const KROTKI: Prety = { liczba: 1, srednica: 12, dlugoscMm: 1000 };

describe('zbiorczy wykaz stali', () => {
  const z = zestawienieZbiorcze([{ sztuk: 5, spis: prety(ZEBRO) }, { sztuk: 1, spis: prety(PLYTA) }, { sztuk: 2, spis: prety(PODCIAG) }]);

  it('masa z objętości prętów razy liczba sztuk', () => {
    const wzor = [5 * masaPretow(ZEBRO), masaPretow(PLYTA), 2 * masaPretow(PODCIAG)];
    expect(z.kolumny.map((k) => k.srednica)).toEqual([8, 20]);

    expect(z.wiersze).toHaveLength(wzor.length);

    for (const [i, masa] of wzor.entries()) expect(Math.abs((z.wiersze[i]?.masa ?? 0) / masa - 1)).toBeLessThan(0.01);
    expect(z.masa).toBeCloseTo(z.wiersze.reduce((s, w) => s + w.masa, 0), 6);
    expect(z.masa).toBeCloseTo(z.kolumny.reduce((s, k) => s + k.masa, 0), 6);
  });

  it('średnica, której element nie ma, zostaje pusta, a dwa gatunki stoją osobno', () => {
    expect(z.wiersze.map((w) => w.wKolumnach.map((v) => v !== null))).toEqual([[false, true], [true, false], [false, true]]);
    expect(zestawienieZbiorcze([{ sztuk: 1, spis: prety(KROTKI) }, { sztuk: 1, spis: prety(KROTKI, 'B500B') }]).kolumny).toHaveLength(2);
  });
});
