import { describe, expect, it } from 'vitest';
import { nowyProjekt, szerokosciWspolpracujace, type PolowyPlyty, type Projekt } from '../src/index.ts';
import { podpora } from './pomoc.ts';

function belka(osie: readonly number[], dlugosc = osie.at(-1)!): Projekt {
  const p = nowyProjekt();

  return { ...p, przekroj: { ksztalt: 'teowy', bw: 300, h: 600, bf: 1200, hf: 120, polka: 'gora' }, belka: { ...p.belka, dlugosc, podpory: osie.map((x, i) => podpora('ABCDE'[i]!, x, i === 0 ? 'przegubowaNieprzesuwna' : 'przegubowaPrzesuwna')) } };
}

const szerokosci = (p: Projekt, polowy: PolowyPlyty): (readonly [string, number, number])[] => szerokosciWspolpracujace(p, polowy).map((m) => [m.nazwa, Math.round(m.l0 * 1000), Math.round(m.bEff)]);

describe('szerokość współpracująca, 5.3.2.1, policzona ręcznie', () => {
  it('przęsła 6 i 8 m, po 1,2 m płyty z każdej strony', () => {
    expect(szerokosci(belka([0, 6, 14]), { lewa: 1200, prawa: 1200 })).toEqual([
      ['Przęsło AB', 5100, 300 + 2 * (240 + 510)], ['Przęsło BC', 6800, 300 + 2 * (240 + 680)], ['Podpora B', 2100, 300 + 2 * 420],
    ]);
  });

  it('jedno przęsło: l₀ to cała rozpiętość, a wąska płyta pracuje cała', () => {
    expect(szerokosci(belka([0, 6]), { lewa: 1000, prawa: 1000 })).toEqual([['Przęsło AB', 6000, 300 + 2 * 800]]);
    expect(szerokosci(belka([0, 6]), { lewa: 300, prawa: 300 })).toEqual([['Przęsło AB', 6000, 300 + 2 * 300]]);
  });

  it('belka przy krawędzi stropu ma płytę tylko z jednej strony, a przy różnych rozstawach każda strona liczy się osobno', () => {
    expect(szerokosci(belka([0, 6]), { lewa: 0, prawa: 1000 })).toEqual([['Przęsło AB', 6000, 300 + 800]]);
    expect(szerokosci(belka([0, 6]), { lewa: 1000, prawa: 2000 })).toEqual([['Przęsło AB', 6000, 300 + 800 + 1000]]);
  });

  it('wspornik 1,5 m za przęsłem 6 m: l₀ = 0,15 · 6 + 1,5', () => { expect(szerokosci(belka([0, 6], 7.5), { lewa: 1200, prawa: 1200 }).find(([nazwa]) => nazwa.startsWith('Wspornik'))).toEqual(['Wspornik z prawej', 2400, 300 + 2 * 480]); });

  it('prostokąt nie ma półki', () => { expect(szerokosciWspolpracujace(nowyProjekt(), { lewa: 1000, prawa: 1000 })).toEqual([]); });
});
