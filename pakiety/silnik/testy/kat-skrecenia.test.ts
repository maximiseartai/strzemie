import { describe, expect, it } from 'vitest';
import { katSkrecenia, przekrojKlockow, wzorCienkoscienny, type Klocek, type KsztaltKlocka } from '../src/index.ts';

const STAL = { E: 210, nu: 0.3 };

const klocek = (id: string, ksztalt: KsztaltKlocka, odjety = false): Klocek => ({ id, ksztalt, x: 0, y: 0, obrot: 0, odbity: false, odjety });

const rura = (D: number, d: number): Klocek[] => [klocek('a', { rodzaj: 'kolo', d: D }), klocek('b', { rodzaj: 'kolo', d }, true)];

const skrecona = (klocki: Klocek[], Ms: number, l = 1) => katSkrecenia(przekrojKlockow(klocki)!, Ms, STAL, l)!;

describe('kąt skręcenia', () => {
  it('rura 200 na 180 mm: I₀ = π(10⁴ − 9⁴)/2 = 5401,97 cm⁴, a φ′ = 0,00275 rad/m przy 12 kNm', () => {
    const { modulGPa, bezwladnoscCm4, naMetrRad, calyRad } = skrecona(rura(200, 180), 12, 3);

    expect(modulGPa).toBeCloseTo(80.769, 3);
    expect(bezwladnoscCm4).toBeCloseTo(5401.97, 1);
    expect(naMetrRad).toBeCloseTo(0.00275, 5);
    expect(calyRad).toBeCloseTo(0.00825, 5);
    expect(skrecona(rura(200, 180), -18).naMetrRad).toBeCloseTo(-0.00413, 5);
  });

  it('koło: τ na brzegu to G·φ′·R', () => {
    const { modulGPa, naMetrRad } = skrecona([klocek('a', { rodzaj: 'kolo', d: 80 })], 3);

    expect(modulGPa * 1e3 * naMetrRad * 0.04).toBeCloseTo((16 * 3e6) / (Math.PI * 80 ** 3), 6);
  });

  it('kwadrat: I_s = 0,1406·a⁴', () => {
    expect(skrecona([klocek('a', { rodzaj: 'prostokat', b: 100, h: 100 })], 1).bezwladnoscCm4 / 1e4).toBeCloseTo(0.1406, 3);
  });

  it('cieniejąca skrzynka: φ′ schodzi się ze wzorem Bredta', () => {
    const roznice = [10, 5, 2.5].map((g) => {
      const klocki = [klocek('a', { rodzaj: 'prostokat', b: 100, h: 200 }), klocek('b', { rodzaj: 'prostokat', b: 100 - 2 * g, h: 200 - 2 * g }, true)];

      return Math.abs(skrecona(klocki, 5).bezwladnoscCm4 / (wzorCienkoscienny(klocki)!.JMm4 / 1e4) - 1);
    });

    expect(roznice[2]).toBeLessThan(0.02);
    expect(roznice[2]).toBeLessThan(roznice[0]!);
  });

  it('krokami dochodzi się do tej samej liczby, a przekrój w kawałkach nie ma jednego kąta', () => {
    const { kroki, naMetrRad, calyRad } = skrecona(rura(100, 80), 2, 4);

    expect(kroki.map((k) => k.symbol)).toEqual(['G', 'I_0', "\\varphi'", '\\varphi']);
    expect(kroki.slice(2).map((k) => k.wynik)).toEqual([naMetrRad, calyRad]);
    expect(katSkrecenia(przekrojKlockow([klocek('a', { rodzaj: 'prostokat', b: 10, h: 10 }), { ...klocek('b', { rodzaj: 'prostokat', b: 10, h: 10 }), x: 100 }])!, 1, STAL, 1)).toBeNull();
  });
});
