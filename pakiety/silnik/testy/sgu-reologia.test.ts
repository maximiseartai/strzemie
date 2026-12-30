import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { betonKlasy, type KlasaBetonu } from '../src/index.ts';
import { pelzanie, skurcz, type KlasaCementu } from '../src/sgu/reologia.ts';

const beton = JSON.parse(readFileSync(new URL('../../../research/dane/beton.json', import.meta.url), 'utf8')) as {
  siatka_testowa: { punkty: { klasa: KlasaBetonu; RH: number; h0: number; t0: number; cement: KlasaCementu; phi_inf: number; eps_cs_inf_promil: number }[] };
  eps_cd0_tablica_3_2: { RH: number[]; wiersze: { fck: number; promil: number[] }[] };
};

describe('pełzanie i skurcz', () => {
  const { punkty } = beton.siatka_testowa;

  it('siatka ma 108 punktów', () => expect(punkty).toHaveLength(108));

  it.each(punkty)('$klasa, RH $RH%, h0 $h0 mm, t0 $t0, cement $cement', ({ klasa, RH, h0, t0, cement, phi_inf, eps_cs_inf_promil }) => {
    const { fck, fcm } = betonKlasy(klasa);
    expect(pelzanie({ fcm, RH, h0, t0, cement }).phi).toBeCloseTo(phi_inf, 3);
    expect(skurcz({ fck, RH, h0, cement }).epsCs * 1000).toBeCloseTo(eps_cs_inf_promil, 4);
  });

  it('odtwarza tablicę 3.2 normy', () => {
    const { RH, wiersze } = beton.eps_cd0_tablica_3_2;
    for (const { fck, promil } of wiersze) {
      promil.forEach((wartosc, i) => {
        // Tablica jest zaokrąglona do 0,01‰.
        expect(Math.abs(skurcz({ fck, RH: RH[i]!, h0: 200 }).epsCd0 * 1000 - wartosc), `C${fck}, RH ${RH[i]}%`).toBeLessThan(0.0055);
      });
    }
  });
});
