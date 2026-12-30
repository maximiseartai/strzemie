import { describe, expect, it } from 'vitest';
import { nowyProjekt, zbudujModel, type GatunekStali, type Model, type Projekt, type Sekcja } from '../src/index.ts';
import { krzywaMK } from '../src/nieliniowa/krzywa-mk.ts';

/** Belka 300×500, d = 450, C30/37, z polem prętów podanym przez stopień zbrojenia. */
function zeStopniem(ro: number, stal: GatunekStali): { model: Model; sekcja: Sekcja } {
  const p = nowyProjekt();
  p.materialy.stalPodluzna = stal;
  const model = zbudujModel(p);
  return { model, sekcja: { ...model.sekcje[0]!, prety: [{ indeksGrupy: 0, nr: 0, y: 50, z: 0, srednica: 20, As: ro * 300 * 450 }] } };
}

describe('krzywa moment-krzywizna', () => {
  // research/02, rozdz. 6.2: niezależny prototyp włóknowy w Pythonie, 200 warstw.
  it.each([
    { ro: 0.0015, stal: 'B500B', Mcr: 36.9, My: 43.9, Mu: 48.5, postac: 'zerwaniePreta' },
    { ro: 0.003, stal: 'B500A', Mcr: 37.6, My: 86, Mu: 93.1, postac: 'zerwaniePreta' },
    { ro: 0.003, stal: 'B500C', Mcr: 37.6, My: 86, Mu: 98.2, postac: 'zmiazdzenie' },
    { ro: 0.007, stal: 'B500B', Mcr: 39.3, My: 194.2, Mu: 208, postac: 'zmiazdzenie' },
    { ro: 0.015, stal: 'B500B', Mcr: 42.9, My: 395.4, Mu: 410, postac: 'zmiazdzenie' },
  ] as const)('ρ = $ro, $stal zgadza się z prototypem włóknowym', ({ ro, stal, Mcr, My, Mu, postac }) => {
    const { model, sekcja } = zeStopniem(ro, stal);
    const k = krzywaMK(model, sekcja, 'dol', 'srednie');
    for (const [nasz, wzor] of [[k.Mcr, Mcr], [k.My!, My], [k.Mu, Mu]] as const) expect(Math.abs(nasz / wzor - 1)).toBeLessThan(0.01);
    expect(k.postac).toBe(postac);
    expect(k.krucha).toBe(false);
  });

  it('za mało prętów: Mu < Mcr, więc przekrój jest kruchy', () => {
    const { model, sekcja } = zeStopniem(0.0008, 'B500B');
    const k = krzywaMK(model, sekcja, 'dol', 'srednie');
    expect(k.krucha).toBe(true);
    expect(Math.abs(k.Mcr / 36.6 - 1)).toBeLessThan(0.01);
    expect(k.Mu).toBeLessThan(28);
    // Po pęknięciu moment spada, zamiast rosnąć.
    const cr = k.punkty.findIndex((p) => p.M === k.Mcr);
    expect(k.punkty[cr + 1]!.M).toBeLessThan(k.Mcr);
  });

  it('za dużo prętów: beton miażdży się, zanim stal zacznie płynąć', () => {
    const { model, sekcja } = zeStopniem(0.045, 'B500B');
    const k = krzywaMK(model, sekcja, 'dol', 'srednie');
    expect(k.My).toBeNull();
    expect(k.krzywiznaY).toBeNull();
    expect(k.postac).toBe('zmiazdzenie');
    // Tabela w research/02 podaje 763,6, bo prototyp szedł krokiem 4·10⁻⁶ 1/mm i minął szczyt. Ten sam prototyp z krokiem 2·10⁻⁷ daje 794,6.
    expect(Math.abs(k.Mu / 794.6 - 1)).toBeLessThan(0.001);
  });

  it('moment rośnie z krzywizną aż do uplastycznienia, a krzywizna rośnie do końca', () => {
    const przekroje: Projekt['przekroj'][] = [
      { ksztalt: 'prostokat', b: 300, h: 500 },
      { ksztalt: 'teowy', bw: 250, h: 600, bf: 1200, hf: 120, polka: 'gora' },
      { ksztalt: 'teowy', bw: 250, h: 600, bf: 1200, hf: 120, polka: 'dol' },
    ];
    for (const przekroj of przekroje) {
      const p = nowyProjekt();
      p.przekroj = przekroj;
      const model = zbudujModel(p);
      for (const strona of ['dol', 'gora'] as const) {
        for (const materialy of ['srednie', 'obliczeniowe'] as const) {
          const k = krzywaMK(model, model.sekcje[0]!, strona, materialy);
          if (k.krucha) continue;
          k.punkty.slice(1).forEach((punkt, i) => {
            const poprzedni = k.punkty[i]!;
            expect(punkt.krzywizna).toBeGreaterThan(poprzedni.krzywizna * (1 - 1e-9));
            if (k.krzywiznaY !== null && punkt.krzywizna <= k.krzywiznaY) expect(punkt.M).toBeGreaterThan(poprzedni.M * (1 - 1e-9));
          });
          expect(Math.max(...k.punkty.map((q) => q.M))).toBeCloseTo(k.Mu, 6);
        }
      }
    }
  });

  it('obliczeniowa nośność prostokąta to As·fyd·(d - 0,416x)', () => {
    const { model, sekcja } = zeStopniem(0.007, 'B500B');
    const Fs = (0.007 * 300 * 450 * 500) / 1.15;
    const x = Fs / ((17 / 21) * 300 * (30 / 1.4));
    expect(krzywaMK(model, sekcja, 'dol', 'obliczeniowe').Mu).toBeCloseTo((Fs * (450 - (99 / 238) * x)) / 1e6, 6);
  });
});
