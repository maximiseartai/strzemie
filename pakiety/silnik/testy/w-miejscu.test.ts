/** Przekrój liczy się w podanym miejscu, a nie w najbliższej stacji, i na życzenie bez prętów. */
import { describe, expect, it } from 'vitest';
import { analizuj, poleWMiejscu, przekrojW, silyWMiejscu, type Projekt, type WynikAnalizy } from '../src/index.ts';
import { losowyProjekt } from './losowy-projekt.ts';
import { belkaNaPodporach, liniowe, podpora, sila, swobodna } from './pomoc.ts';

const policz = (p: Projekt): Extract<WynikAnalizy, { ok: true }> => {
  const w = analizuj(p);
  if (!w.ok) throw new Error('belka się nie policzyła');
  return w;
};

/** Wrocław, przykład 3: teownik 60 × 80 mm, 3 m, utwierdzenie przesuwne w pionie z lewej, podpora z prawej i 1 kN/m. */
const zWroclawia = (): Projekt => belkaNaPodporach([3], 3, [liniowe('q', 'G', 1, 0, 3)], (p) => {
  p.belka.podpory = [podpora('A', 0, 'utwierdzeniePrzesuwneWPoprzek'), podpora('B', 3, 'przegubowaPrzesuwna')];
  p.przekroj = { ksztalt: 'teowy', bw: 20, h: 80, bf: 60, hf: 20, polka: 'gora' };
  p.ciezarWlasny = false;
});

describe('przekrój w podanym miejscu', () => {
  it('Wrocław: M, V, σ i τ w x = 2,5 m, choć stacja leży obok', () => {
    const w = policz(zWroclawia());
    expect(Math.min(...Array.from(w.model.x, (v) => Math.abs(v - 2.5)))).toBeGreaterThan(1e-4);
    const p = przekrojW(w, 'teraz', 2.5, 'beton');
    expect(p.x).toBe(2.5);
    expect(p.M).toBeCloseTo(1.375, 6);
    // Punkt A leży 4 cm od góry. W źródle 10,1 i 2,21 MPa.
    const { sigma, tau } = poleWMiejscu(w.model, w.analiza, 'teraz', 2.5, true)({ y: 40, z: 0 });
    expect(sigma).toBeCloseTo(10.11, 2);
    expect(Math.abs(tau.y)).toBeCloseTo(2.21, 2);
    expect(p.prety).toEqual([]);
    expect(p.zarysowany).toBe(false);
  });

  it('w stacji zostaje jej własna liczba, a między stacjami M i V zgadzają się z gęstszą belką', () => {
    for (let ziarno = 1; ziarno <= 12; ziarno++) {
      const w = analizuj(losowyProjekt(ziarno, false));
      if (!w.ok) continue;
      const { model, analiza } = w;
      const { sily } = analiza.stany.teraz;
      const i = Math.floor(model.x.length / 3);
      expect(przekrojW(w, 'teraz', model.x[i]!).x).toBe(model.x[i]);
      for (let k = 1; k < model.x.length; k += 7) {
        const [a, b] = [model.x[k - 1]!, model.x[k]!];
        if (b - a < 1e-5) continue;
        const m = silyWMiejscu(model, analiza.stany.teraz, (a + b) / 2);
        expect(m.x).toBe((a + b) / 2);
        expect(m.V).toBeCloseTo((sily.V[k - 1]! + sily.V[k]!) / 2, 9);
        const strzalka = m.M - (sily.M[k - 1]! + sily.M[k]!) / 2;
        // Druga pochodna M to -q, więc strzałka paraboli ma znak i wielkość zmiany V.
        expect(strzalka).toBeCloseTo(-((sily.V[k]! - sily.V[k - 1]!) * (b - a)) / 8, 9);
      }
    }
  });

  it('na skoku siły bierze stronę lewą, a tuż za nim już prawą', () => {
    const w = policz(swobodna(4, [sila('P', 'G', 2, 100)], (p) => { p.ciezarWlasny = false; }));
    const V = (x: number) => silyWMiejscu(w.model, w.analiza.stany.teraz, x).V;
    expect(V(1.999)).toBeCloseTo(50, 6);
    expect(V(2.001)).toBeCloseTo(-50, 6);
  });
});
