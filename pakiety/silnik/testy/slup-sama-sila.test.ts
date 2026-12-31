import { describe, expect, it } from 'vitest';
import { krokiSlupa, policzSlup, type DaneSlupa, type Krok } from '../src/index.ts';
import { boki, slup, zbrojenie, zestaw } from './slup-pomoc.ts';

const AS = (4 * Math.PI * 16 ** 2) / 4;

const zSila = (N: number): DaneSlupa => slup({ przekroj: { ksztalt: 'prostokat', b: 300, h: 300 }, prety: zbrojenie(boki(2, 16), 35), beton: 'C25/30', zestawy: [zestaw(N, [5, 5])] });

function samaSila(N: number): Krok[] {
  const d = zSila(N);

  return krokiSlupa(d, policzSlup(d)).find((r) => r.id === 'nosnosc')!.czesci.at(-1)!.kroki;
}

describe('nośność słupa na samą siłę, 6.1(5)', () => {
  it('ściskanie: beton bez miejsca po prętach i stal przy skróceniu 2‰', () => {
    expect(samaSila(900)[0]!.wynik).toBeCloseTo(((25 / 1.4) * (300 * 300 - AS) + 200e3 * 0.002 * AS) / 1e3, 3);
  });

  it('rozciąganie: same pręty', () => {
    expect(samaSila(-50)[0]!.wynik).toBeCloseTo(((500 / 1.15) * AS) / 1e3, 3);
  });

  it('bez siły nie ma o czym mówić', () => {
    expect(samaSila(0)).toEqual([]);
  });
});
