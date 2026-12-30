import { describe, expect, it } from 'vitest';
import { NAZWY_JAWNE, WIELKOSCI } from '../src/index.ts';
import { sprawdzKod, wykonaj } from '../src/node.ts';
import { policzPorcje } from '../src/losowanie.ts';
import { kodPotegowy, najmniejszeKwadraty } from '../src/potegowy.ts';
import { wejscieRekordu } from '../src/umowa.ts';

describe('wzór potęgowy', () => {
  it('najmniejsze kwadraty: prosta przez punkty (0,1), (1,2), (2,6) ma wyraz wolny 0,5 i nachylenie 2,5', () => {
    const [a, b] = najmniejszeKwadraty([[1, 0], [1, 1], [1, 2]], [1, 2, 6]);
    expect(a).toBeCloseTo(0.5, 12);
    expect(b).toBeCloseTo(2.5, 12);
  });

  it('odtwarza wzór, który naprawdę jest potęgowy, a w regresji rysy pomija belki niezarysowane', () => {
    const belki = policzPorcje({ zakres: 'podstawowy', ziarno: 4, od: 0, ile: 240, pomin: new Set() }).flatMap((r, i) => (typeof r === 'string' ? [] : [{
      ...r, id: `x${i}`, zbior: 'wlasny' as const,
      m_rd_knm: 3e-4 * r.as_dol_mm2 ** 0.9 * r.d_mm ** 1.1, w_k_mm: i % 5 === 0 ? 0 : (0.01 * r.m_qp_knm ** 0.5) / r.b_mm ** 0.2,
    }]));
    const kontrola = sprawdzKod(kodPotegowy(belki), { limity: null });
    if (!kontrola.ok) throw new Error(kontrola.bledy.join());
    const w = wykonaj({ kod: kontrola.kod, nazwy: NAZWY_JAWNE, wiersze: belki.map(wejscieRekordu) });
    if (!w.ok) throw new Error(w.bledy.join());
    const [m, rysa] = [WIELKOSCI.indexOf('m_rd_knm'), WIELKOSCI.indexOf('w_k_mm')];
    belki.forEach((r, i) => {
      expect(Math.abs(w.wyniki[i]![m]! / r.m_rd_knm - 1)).toBeLessThan(1e-3);
      if (r.w_k_mm > 0) expect(Math.abs(w.wyniki[i]![rysa]! / r.w_k_mm - 1)).toBeLessThan(1e-3);
    });
  });
});
