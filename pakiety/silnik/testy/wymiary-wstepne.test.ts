/** Wymiary wstępne: rachunek na kartce i to, że belka z propozycji naprawdę potrzebuje tyle stali, ile założono. */
import { describe, expect, it } from 'vitest';
import { bezWymiarowWstepnych, momentDoWymiarow, propozycjeWymiarow, wymiarujZginanie, wymiaryWstepne, zbudujModel, type KlasaBetonu, type Projekt } from '../src/index.ts';
import { liniowe, policz, swobodna } from './pomoc.ts';

const belka = (q: number, zmien: (p: Projekt) => void = () => {}) => policz(swobodna(6, [liniowe('q', 'G', q, 0, 6)], (p) => { Object.assign(p.parametry, { gammaGsup: 1, gammaGinf: 1, ksi: 1 }); zmien(p); }));

describe('wymiary wstępne', () => {
  it('C30/37, ρ = 1%, M = 180 kNm, b = 250 mm: na kartce d = 429,3 mm i h = 500 mm', () => {
    const { model, analiza } = belka(40);
    expect(momentDoWymiarow(analiza)).toBeCloseTo(180, 6);
    const xi = (0.01 * (500 / 1.15)) / (30 / 1.4);
    const d = Math.sqrt(180e6 / (xi * (1 - xi / 2) * (30 / 1.4) * 250));
    const w = wymiaryWstepne(model, 180, 250, 0.01);
    expect(w.d).toBeCloseTo(d, 6);
    expect(d).toBeCloseTo(429.3, 1);
    // Otulina i strzemię z belki testowej oraz połowa ⌀20.
    expect(d + model.projekt.zbrojenie.otulina + 8 + 10).toBeLessThanOrEqual(500);
    expect([w.h, w.proporcja, w.proporcjonalna]).toEqual([500, 0.5, true]);
  });

  it.each([['C20/25', 0.008, 60], ['C30/37', 0.0125, 45], ['C50/60', 0.015, 90]] as const)('%s, ρ = %f: wzory na zbrojenie oddają założony stopień', (beton: KlasaBetonu, ro, q) => {
    const { model, analiza } = belka(q, (p) => { p.materialy.beton = beton; });
    const M = momentDoWymiarow(analiza);
    const w = wymiaryWstepne(model, M, 300, ro);
    // Belka o dokładnie takim d: wysokość bez zaokrąglenia, a pręty w jednym rzędzie, bo są cienkie i jest szeroko.
    const dokladna = belka(q, (p) => {
      p.materialy.beton = beton;
      p.przekroj = { ksztalt: 'prostokat', b: 300, h: w.d + p.zbrojenie.otulina + 8 + 10 };
    });
    const z = wymiarujZginanie(dokladna.model, dokladna.analiza, 'dol')!;
    expect(z.podejscia[0]!.As1 / (300 * w.d)).toBeCloseTo(ro, 6);
  });

  it('propozycja ma dobrą proporcję, a obok stoją szerokości, które jej nie mają', () => {
    const { model, analiza } = belka(50);
    const { wiersze, najlepsza } = propozycjeWymiarow(model, momentDoWymiarow(analiza), 0.01);
    expect(najlepsza.proporcjonalna).toBe(true);
    expect(wiersze).toContain(najlepsza);
    expect([wiersze[0]!.proporcjonalna, wiersze.at(-1)!.proporcjonalna]).toEqual([false, false]);
    for (const [i, w] of wiersze.entries()) if (i > 0) expect(w.d).toBeLessThan(wiersze[i - 1]!.d);
  });

  it('za dużo stali na słaby beton i kształt, którego wzory nie obejmują', () => {
    expect(wymiaryWstepne(belka(40, (p) => { p.materialy.beton = 'C16/20'; }).model, 180, 250, 0.015).zaDuzoStali).toBe(true);
    const teowa = zbudujModel(swobodna(6, [], (p) => { p.przekroj = { ksztalt: 'teowy', bw: 250, h: 500, bf: 800, hf: 120, polka: 'gora' }; }));
    expect(bezWymiarowWstepnych(teowa)).toContain('prostokąta');
  });
});
