import { describe, expect, it } from 'vitest';
import { fazyPrzekroju, type Przekroj } from '../src/index.ts';
import { przekrojTestowy } from './przekroj-testowy.ts';

const CM4 = 1e4;

describe('faza I i II ze źródeł', () => {
  // P. Janikowska, Zadanie z konstrukcji betonowych, Politechnika Gdańska. Teowy 40/20 × 50 cm, półka 15 cm, d = 45 cm, A_s = 28,53 cm², α_e = 22,58.
  it('teownik z Politechniki Gdańskiej', () => {
    const przekroj: Przekroj = { ksztalt: 'teowy', bw: 200, h: 500, bf: 400, hf: 150, polka: 'gora' };
    const { model, sekcja } = przekrojTestowy(przekroj, { dol: [{ As: 2853, y: 50 }] });
    const II = fazyPrzekroju(model, sekcja, 252.72, { rodzaj: 'liniowe', alfaE: 22.58 }).II!;
    expect(Math.abs(II.x / 10 - 25.95)).toBeLessThan(0.01);
    expect(Math.abs(II.I / CM4 / 457_996.92 - 1)).toBeLessThan(1e-3);
    // Autorka nie odejmuje betonu w miejscu pręta, więc w fazie I bierze α_e zamiast α_e - 1. W momencie statycznym ma też błąd dodawania:
    // 25 000 + 2250 + 28 989 to 56 239, a nie 58 485 cm³. Jej oś leży więc 1,15 cm za nisko, a I_I jest policzone względem tej osi.
    const { I } = fazyPrzekroju(model, sekcja, 252.72, { rodzaj: 'liniowe', alfaE: 23.58 });
    const A = 1944.12;
    expect(Math.abs(I.x / 10 - 56_239.3 / A)).toBeLessThan(0.01);
    expect(Math.abs((I.I / CM4 + A * (30.08 - I.x / 10) ** 2) / 536_121.23 - 1)).toBeLessThan(1e-3);
  });

  // L. Chodor, Rysy i ugięcia żelbetu, przykład R-1. Prostokąt 30 × 50 cm, d = 45 cm, 4⌀20, α_e = 6,452, M = 124,4 kNm.
  it('prostokąt zbrojony pojedynczo', () => {
    const { model, sekcja } = przekrojTestowy({ ksztalt: 'prostokat', b: 300, h: 500 }, { dol: [{ As: 1257, y: 50 }] });
    const zAlfa = (alfaE: number) => fazyPrzekroju(model, sekcja, 124.4, { rodzaj: 'liniowe', alfaE });
    const { II } = zAlfa(6.452);
    expect(Math.abs(II!.x / 10 - 13.127)).toBeLessThan(0.005);
    expect(Math.abs(II!.I / CM4 / 105_010 - 1)).toBeLessThan(1e-3);
    expect(Math.abs(II!.sigmaS - 243.6)).toBeLessThan(0.3);
    // To samo założenie o α_e w fazie I.
    const { I } = zAlfa(7.452);
    expect(Math.abs(I.x / 10 - 26.025)).toBeLessThan(0.005);
    expect(Math.abs(I.I / CM4 / 343_276.6 - 1)).toBeLessThan(1e-3);
    expect(Math.abs(I.sigmaCt - 8.7)).toBeLessThan(0.05);
  });

  // Tamże, drugi przykład, za C. Goodchild, Worked Examples to Eurocode 2. Prostokąt 40 × 60 cm, pręty po obu stronach, α_e = 15, M = 300 kNm.
  it('prostokąt zbrojony podwójnie', () => {
    const { model, sekcja } = przekrojTestowy({ ksztalt: 'prostokat', b: 400, h: 600 }, { dol: [{ As: 2714, y: 52 }], gora: [{ As: 452, y: 554 }] });
    const II = fazyPrzekroju(model, sekcja, 300, { rodzaj: 'liniowe', alfaE: 15 }).II!;
    expect(Math.abs(II.x - 237.8)).toBeLessThan(1);
    expect(Math.abs(II.sigmaS - 234.1)).toBeLessThan(1.5);
  });
});

describe('co zmienia rysa', () => {
  const przekroj: Przekroj = { ksztalt: 'teowy', bw: 250, h: 600, bf: 800, hf: 120, polka: 'gora' };
  const { model, sekcja } = przekrojTestowy(przekroj, { dol: [{ As: 1500, y: 50 }], gora: [{ As: 400, y: 555 }] });
  const prawo = { rodzaj: 'srednie' } as const;

  it('strefa ściskana się kurczy, sztywność spada, a beton i stal pracują mocniej', () => {
    const { I, II } = fazyPrzekroju(model, sekcja, 100, prawo);
    expect(II!.x).toBeLessThan(I.x);
    expect(II!.I).toBeLessThan(I.I);
    expect(II!.sigmaC).toBeLessThan(I.sigmaC);
    expect(II!.sigmaS).toBeGreaterThan(3 * I.sigmaS);
    expect([I.sigmaCt > 0, II!.sigmaCt]).toEqual([true, 0]);
  });

  it('przy momencie rysującym rozciągany beton ma w fazie I dokładnie f_ctm', () => {
    for (const znak of [1, -1]) {
      const { Mcr } = fazyPrzekroju(model, sekcja, znak, prawo);
      expect(fazyPrzekroju(model, sekcja, znak * Mcr, prawo).I.sigmaCt).toBeCloseTo(model.beton.fctm, 9);
    }
  });

  it('ujemny moment rozciąga górę, więc oś w fazie II schodzi na dół', () => {
    const { rozciagana, I, II } = fazyPrzekroju(model, sekcja, -50, prawo);
    expect(rozciagana).toBe('gora');
    expect(II!.yOsi).toBe(II!.x);
    expect(I.beton(600)).toBeCloseTo(I.sigmaCt, 9);
    expect(II!.beton(600)).toBe(0);
    expect(II!.stal(555)).toBeCloseTo(II!.sigmaS, 9);
    expect(II!.beton(0)).toBeCloseTo(II!.sigmaC, 9);
  });

  it('bez prętów nie ma fazy II', () => {
    const beton = przekrojTestowy(przekroj);
    expect(fazyPrzekroju(beton.model, beton.sekcja, 10, prawo).II).toBeNull();
  });
});
