import { describe, expect, it } from 'vitest';

import { analizuj, sladObliczen, type Projekt } from '../src/index.ts';

import { belkaNaPodporach, liniowe } from './pomoc.ts';

const B = 300;

const F_CD = 30 / 1.4;

const NI_PRIM = 1 - 30 / 250;

const GAMMA_G = 1.35;

function docisk(p: Projekt) {
  const w = analizuj(p);

  if (!w.ok) {
    throw new Error('Belka ma się policzyć.');
  }

  const kroki = new Map(sladObliczen(w, 'docisk').map(({ symbol, wynik }) => [symbol, wynik]));

  return { warunek: w.analiza.sprawdzenia.find(({ id }) => id === 'docisk')!, kroki };
}

const zPodporami = (osie: number[], szerokosci: readonly number[], q: number, zmien: (p: Projekt) => void = () => {}): Projekt =>
  belkaNaPodporach(osie, osie.at(-1)!, [liniowe('g', 'G', q, 0, osie.at(-1)!)], (p) => {
    p.materialy.beton = 'C30/37';
    p.belka.podpory.forEach((podpora, i) => {
      podpora.szerokosc = szerokosci[i]!;
    });
    p.zbrojenie.strzemiona = [];
    zmien(p);
  });

describe('podpora skrajna: węzeł z kotwionymi prętami', () => {
  const [L, q, a] = [4, 40, 200];

  const R = GAMMA_G * ((q * L) / 2) * 1e3;

  const { warunek, kroki } = docisk(zPodporami([0, L], [a, a], q));

  it('nacisk na podporę rozłożony równomiernie, 6.7(2), bez rozchodzenia się na boki', () => {
    expect(kroki.get(String.raw`\sigma_1`)).toBeCloseTo(R / (a * B), 6);
  });

  it('krzyżulec pod 45° wchodzi w węzeł pasmem a·sin θ, więc ściska beton dwa razy mocniej, 6.5.4(4) i rys. 6.27', () => {
    expect(kroki.get('a_2')).toBeCloseTo(a * Math.SQRT1_2, 6);
    expect(kroki.get(String.raw`\sigma_2`)).toBeCloseTo((2 * R) / (a * B), 6);
    expect(warunek.wartosc).toBeCloseTo((2 * R) / (a * B), 6);
  });

  it('granica to 0,85·ν′·f_cd, 6.5.4(4), wzór (6.61)', () => {
    expect(warunek.granica).toBeCloseTo(0.85 * NI_PRIM * F_CD, 9);
  });

  it('druga warstwa prętów poszerza węzeł o u·cos θ, 6.5.4(4) i rys. 6.27', () => {
    const zDwiemaWarstwami = docisk(zPodporami([0, L], [a, a], q, (p) => {
      p.zbrojenie.prety.push({ ...p.zbrojenie.prety[0]!, id: 'druga', warstwa: 2 });
    })).kroki.get('a_2')!;

    const odstepOsiWarstw = zDwiemaWarstwami / Math.SQRT1_2 - a;

    expect(odstepOsiWarstw).toBeGreaterThanOrEqual(20 + 20);
    expect(odstepOsiWarstw).toBeLessThan(20 + 30);
  });
});

describe('podpora pośrednia: schodzą się same pasma ściskane', () => {
  const [L, q, a] = [4, 40, 150];

  const { warunek } = docisk(zPodporami([0, L, 2 * L], [900, a, 900], q));

  it('reakcja 1,25·q·L naciska wprost, a granica to pełne ν′·f_cd, 6.5.4(4), wzór (6.60)', () => {
    expect(warunek.x).toBe(L);
    expect(warunek.wartosc).toBeCloseTo((GAMMA_G * 1.25 * q * L * 1e3) / (a * B), 4);
    expect(warunek.granica).toBeCloseTo(NI_PRIM * F_CD, 9);
  });
});
