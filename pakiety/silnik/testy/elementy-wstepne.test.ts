import { describe, expect, it } from 'vitest';
import { betonKlasy, PARAMETRY_PL, plytaWstepna, slupWstepny, stalGatunku, stopaWstepna } from '../src/index.ts';

describe('wymiary wstępne policzone ręcznie', () => {
  it('płyta o przęśle 2,40 m: od 2400/30 do 2400/20', () => {
    const { od, do: dokad } = plytaWstepna(2.4);
    expect([od, dokad]).toEqual([80, 120]);
  });

  it('słup C30/37 na 2000 kN: 2 000 000 / ((21,43 + 0,01 · 350) · 350), bo stal skraca się razem z betonem o 1,75‰', () => {
    const { wymiar, kroki } = slupWstepny({ N: 2000, b: 350, ro: 0.01, beton: betonKlasy('C30/37'), stal: stalGatunku('B500SP'), parametry: PARAMETRY_PL });
    expect(kroki[0]!.wynik).toBeCloseTo(350, 9);
    expect(wymiar).toBeCloseTo(2e6 / ((30 / 1.4 + 3.5) * 350), 6);
  });

  it('stopa na 1000 kN i 250 kPa: pierwiastek z 1,1 · 1000 / 250', () => {
    expect(stopaWstepna(1000, 250).wymiar).toBeCloseTo(Math.sqrt(4.4), 9);
  });
});
