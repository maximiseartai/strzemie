/** Smukłość i siła krytyczna pręta z klocków, policzone na kartce. */
import { describe, expect, it } from 'vitest';
import { krokiWyboczenia, naprezenieKrytyczne, przekrojKlockow, smukloscGraniczna, wyboczenieKlockow, type Klocek, type PretSciskany } from '../src/index.ts';

const prostokat = (b: number, h: number, x = 0, y = 0): Klocek => ({ id: `${x}/${y}`, ksztalt: { rodzaj: 'prostokat', b, h }, x, y, obrot: 0, odbity: false, odjety: false });
const stal: Pick<PretSciskany, 'E' | 'RH' | 'Re'> = { E: 205, RH: 200, Re: 240 };

describe('pręt 40 na 60 mm', () => {
  const p = przekrojKlockow([prostokat(40, 60)])!;
  it('smukły: decyduje słabsza oś, a siła jest ze wzoru Eulera', () => {
    const w = wyboczenieKlockow(p, { L: 2, mi: [1, 1], ...stal });
    // i = h/√12, więc λ = 2000·√12/60 i 2000·√12/40.
    expect(w.plaszczyzny.map((q) => q.lambda)).toEqual([expect.closeTo(115.470, 3), expect.closeTo(173.205, 3)]);
    expect([w.decyduje, w.wzor]).toEqual([1, 'euler']);
    expect(w.lambdaGr).toBeCloseTo(Math.PI * Math.sqrt(1025), 9);
    // F = π²·E·I/l², I = 60·40³/12 = 320 000 mm⁴.
    expect(w.Fkr).toBeCloseTo((Math.PI ** 2 * 205_000 * 320_000) / 2000 ** 2 / 1000, 6);
  });
  it('lepsze podparcie w słabszej płaszczyźnie przenosi wyboczenie do drugiej', () => {
    const w = wyboczenieKlockow(p, { L: 2, mi: [1, 0.5], ...stal });
    expect(w.plaszczyzny.map((q) => q.lw)).toEqual([2, 1]);
    expect(w.decyduje).toBe(0);
  });
  it('krępy: Tetmajer-Jasiński, między R_e a R_H', () => {
    const w = wyboczenieKlockow(p, { L: 0.6, mi: [1, 1], ...stal });
    expect(w.wzor).toBe('tetmajer');
    expect(w.sigmaKr).toBeCloseTo(240 - (40 * w.plaszczyzny[1].lambda) / w.lambdaGr, 9);
    const kroki = krokiWyboczenia(p, { L: 0.6, mi: [1, 1], ...stal }, w);
    expect(kroki.map((k) => k.symbol)).toEqual(['i_y', String.raw`\lambda_y`, 'i_z', String.raw`\lambda_z`, String.raw`\lambda_{gr}`, String.raw`\sigma_{kr}`, 'F_{kr}']);
    expect(kroki.at(-1)!.wynik).toBeCloseTo((w.sigmaKr * 2400) / 1000, 9);
  });
});

it('oba wzory spotykają się w smukłości granicznej, w której naprężenie to R_H', () => {
  const gr = smukloscGraniczna(stal.E, stal.RH);
  for (const lambda of [gr - 1e-9, gr, gr + 1e-9]) expect(naprezenieKrytyczne(lambda, stal)).toBeCloseTo(200, 6);
});

it('przekrój bez osi symetrii liczy się w osiach głównych', () => {
  const p = przekrojKlockow([prostokat(20, 100, 10, 50), prostokat(80, 20, 60, 10)])!;
  const w = wyboczenieKlockow(p, { L: 3, mi: [1, 1], ...stal });
  expect(w.plaszczyzny.map((q) => q.os)).toEqual(['1', '2']);
  expect(w.plaszczyzny[0].I + w.plaszczyzny[1].I).toBeCloseTo(p.Ix + p.Iy, 3);
  expect(w.plaszczyzny[1].I).toBeLessThan(Math.min(p.Ix, p.Iy));
});
