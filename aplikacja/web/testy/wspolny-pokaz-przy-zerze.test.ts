import { describe, expect, it } from 'vitest';
import { projektStartowy } from '@strzemie/silnik';
import { PODCIAG } from './badane-belki.ts';
import { najwieksza, obrazNieZalezyOdObciazen, obrazPrzyZerze, W_PIERWSZEJ_POLOWIE, zPomylkami } from './obraz-przy-zerze.ts';

describe('przy suwaku na zerze', () => {
  obrazNieZalezyOdObciazen((nr) => nr < W_PIERWSZEJ_POLOWIE);

  it.each([PODCIAG, projektStartowy()].map((p) => [p.nazwa, p] as const))('%s: belka jest prosta i bez rys, z każdą pomyłką', (_, projekt) => {
    for (const p of zPomylkami(projekt)) {
      const { pola } = obrazPrzyZerze(p);

      expect(najwieksza(pola.rysa)).toBe(0);
      expect(najwieksza(pola.rysaSkosna)).toBe(0);
      expect(najwieksza(pola.ugiecie)).toBeLessThan(p.belka.dlugosc);
    }
  });
});
