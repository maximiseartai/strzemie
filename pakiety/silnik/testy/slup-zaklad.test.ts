import { describe, expect, it } from 'vitest';

import { policzSlup, type DaneSlupa, type PretySlupa, type Sprawdzenie } from '../src/index.ts';
import { najkrotszyZaklad, strzemionaNaZakladzie } from '../src/slup/index.ts';

import { losowe } from './pomoc.ts';
import { boki, slup, zbrojenie, zestaw } from './slup-pomoc.ts';

const F_YD = 500 / 1.15;

const F_BD = (2.25 * 0.7 * 0.3 * Math.cbrt(30 ** 2)) / 1.4;

const pole = (srednica: number): number => (Math.PI * srednica ** 2) / 4;

const zaklad = (srednica: number): number => Math.ceil((1.5 * (srednica / 4) * F_YD) / F_BD / 10) * 10;

interface Uklad {
  readonly prety: PretySlupa;
  readonly strzemiona?: readonly [srednica: number, rozstaw: number];
  readonly l?: number;
}

const dane = ({ prety, strzemiona: [strzemie, rozstaw] = [8, 100], l = 4 }: Uklad): DaneSlupa => {
  const z = zbrojenie(prety, 30, strzemie);

  return slup({ przekroj: { ksztalt: 'prostokat', b: 400, h: 400 }, prety: { ...z, strzemiona: { ...z.strzemiona, rozstawPrzyKoncach: rozstaw } }, zestawy: [zestaw(1000)], l, l0: l });
};

const warunek = (uklad: Uklad, id: string): Sprawdzenie => {
  const sprawdzenie = policzSlup(dane(uklad)).sprawdzenia.find((s) => s.id === id);

  if (!sprawdzenie) throw new Error(`Brakuje warunku ${id}.`);

  return sprawdzenie;
};

describe('zakład przy dole słupa', () => {
  it.each([12, 16, 20, 25, 32])('⌀%s: 1,5 podstawowej długości zakotwienia, 8.7.3(1) i tabl. 8.3', (srednica) => {
    expect(warunek({ prety: boki(2, srednica) }, 'zakladPretowSlupa').wartosc).toBe(zaklad(srednica));
  });

  it('w niskim słupie długi zakład się nie mieści', () => {
    expect(warunek({ prety: boki(2, 32), l: 1.5 }, 'zakladPretowSlupa').status).toBe('przekroczone');
  });
});

describe('strzemiona na zakładzie, 8.7.4.1(3) i rys. 8.9', () => {
  it('liczą się strzemiona z obu skrajnych trzecich części, a mają mieć razem pole jednego pręta', () => {
    const naKoncu = Math.floor(zaklad(25) / 3 / 100) + 1;

    const s = warunek({ prety: boki(2, 25) }, 'strzemionaZakladu');

    expect(s.wartosc).toBeCloseTo(2 * naKoncu * pole(8), 9);
    expect(s.granica).toBeCloseTo(pole(25), 9);
  });

  it('za rzadkie albo za cienkie nie przechodzą', () => {
    expect(warunek({ prety: boki(2, 32), strzemiona: [8, 140] }, 'strzemionaZakladu').status).toBe('przekroczone');
    expect(warunek({ prety: boki(2, 20), strzemiona: [12, 160] }, 'strzemionaZakladu').status).toBe('przekroczone');
    expect(warunek({ prety: boki(2, 20), strzemiona: [12, 150] }, 'strzemionaZakladu').status).not.toBe('przekroczone');
  });

  it('pręty cieńsze niż 20 mm tego nie wymagają, 8.7.4.1(2)', () => {
    expect(warunek({ prety: boki(2, 16), strzemiona: [8, 240] }, 'strzemionaZakladu').status).toBe('nieDotyczy');
    expect(warunek({ prety: boki(2, 20), strzemiona: [8, 240] }, 'strzemionaZakladu').status).toBe('przekroczone');
  });

  it('strzemiona, które daje program, spełniają ten warunek przy każdej średnicy i każdym rozstawie', () => {
    const r = losowe(20_261_232);

    for (let nr = 0; nr < 2000; nr++) {
      const srednica = r.z([12, 16, 20, 25, 28, 32]);

      const [rozstaw, dlugosc] = [r.miedzy(150, 400), najkrotszyZaklad(srednica)];

      const s = strzemionaNaZakladzie({ srednica, dlugosc, najcienszeStrzemie: Math.max(8, srednica / 4), rozstaw, przyKoncach: 0.6 * rozstaw });

      const naKoncu = Math.floor(dlugosc / 3 / s.rozstawPrzyKoncach) + 1;

      expect(s.rozstawPrzyKoncach, `⌀${srednica}`).toBeGreaterThanOrEqual(70);
      expect(s.rozstawPrzyKoncach).toBeLessThanOrEqual(0.6 * rozstaw);

      if (srednica < 20) continue;

      expect(2 * naKoncu * pole(s.srednica), `⌀${srednica} co ${rozstaw}`).toBeGreaterThanOrEqual(pole(srednica));
      expect(s.rozstawPrzyKoncach).toBeLessThanOrEqual(150);
    }
  });
});
