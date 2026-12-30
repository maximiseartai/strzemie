import { describe, expect, it } from 'vitest';
import { obwiedniaSgn, PRZYKLADY, przypadkiPodstawowe, zbudujModel } from '../src/index.ts';

/** Siły z niezależnej kontroli autora przykładów, kombinacje 6.10a i 6.10b (research/dane/belki-przykladowe.json). */
import dane from '../../../research/dane/belki-przykladowe.json' with { type: 'json' };

describe('przykładowe belki', () => {
  it.each(PRZYKLADY.map((p) => [p.id, p] as const))('%s: obwiednia zgadza się z niezależną kontrolą', (id, { projekt }) => {
    const model = zbudujModel(projekt);
    const przypadki = przypadkiPodstawowe(model);
    if (!przypadki.ok) throw new Error(przypadki.blad.opis);
    const o = obwiedniaSgn(model, przypadki.wartosc);
    const kontrola = dane.przyklady.find((b) => b.id === id)!.kontrola as unknown as Record<string, Record<string, { wartosc: number }>>;
    const oczekiwane = kontrola['sily_6_10a_6_10b'] ?? kontrola['sily_6_10']!;
    const max = (t: Float64Array) => t.reduce((a, v) => Math.max(a, v), -Infinity);
    const min = (t: Float64Array) => t.reduce((a, v) => Math.min(a, v), Infinity);
    const policzone: Record<string, number> = {
      M_max_kNm: max(o.Mmax), M_min_kNm: min(o.Mmin), V_max_kN: Math.max(max(o.Vmax), -min(o.Vmin)),
    };
    for (const [nazwa, { wartosc }] of Object.entries(oczekiwane)) {
      expect.soft(policzone[nazwa], nazwa).toBeCloseTo(wartosc, 0);
    }
  });
});
