import { describe, expect, it } from 'vitest';
import { ciagSobola } from '../src/sobol.ts';

describe('ciąg Sobola', () => {
  it('bez ziarna zgadza się z scipy.stats.qmc.Sobol(d=13, scramble=False, bits=32)', () => {
    const punkt = ciagSobola();
    expect(punkt(0)).toEqual(Array.from({ length: 13 }, () => 0));
    expect(punkt(4)).toEqual([0.375, 0.375, 0.625, 0.875, 0.375, 0.125, 0.375, 0.875, 0.875, 0.625, 0.875, 0.375, 0.375]);
    expect(punkt(999)).toEqual([
      0.1572265625, 0.9091796875, 0.0810546875, 0.9892578125, 0.9677734375, 0.8447265625, 0.8583984375, 0.7119140625, 0.8134765625,
      0.6318359375, 0.0224609375, 0.4423828125, 0.4736328125,
    ]);
  });

  it('z ziarnem nadal trafia po równo w każdą szesnastą część każdego wymiaru', () => {
    const punkt = ciagSobola(12345);
    const punkty = Array.from({ length: 256 }, (_, i) => punkt(i));
    for (let w = 0; w < 13; w++) {
      const kubelki = Array.from({ length: 16 }, () => 0);
      for (const p of punkty) kubelki[Math.floor(p[w]! * 16)]!++;
      expect(kubelki).toEqual(Array.from({ length: 16 }, () => 16));
    }
    expect(ciagSobola(12346)(5)).not.toEqual(punkt(5));
  });
});
