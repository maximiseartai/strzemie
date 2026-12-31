import { describe, expect, it } from 'vitest';
import { analizujPlyte, nowaPlyta, poleKola, wykazPlyty, type Plyta } from '../src/index.ts';

const plyta = (przesla: readonly number[], z: Partial<Plyta['zbrojenie']> = {}): Plyta => {
  const n = nowaPlyta();
  const osie = przesla.reduce<number[]>((x, l) => [...x, x.at(-1)! + l], [0]);
  const L = osie.at(-1)!;
  return {
    ...n, belka: { dlugosc: L, podpory: osie.map((x, i) => ({ ...n.belka.podpory[i === 0 ? 0 : 1]!, id: String.fromCharCode(65 + i), x, szerokosc: 250 })) },
    zbrojenie: { ...n.zbrojenie, prety: n.zbrojenie.prety.map((g) => ({ ...g, doX: L })), ...z }, obciazenia: n.obciazenia.map((o) => ({ ...o, x2: L })) as Plyta['obciazenia'],
  };
};
const wykaz = (p: Plyta, szerokosc: number) => { const w = analizujPlyte(p); if (!w.ok) throw new Error('płyta'); return wykazPlyty(w, szerokosc); };

describe('wykaz stali płyty', () => {
  it('krótka płyta: pręty od krawędzi do krawędzi oparcia, a sztuk tyle, żeby rozstaw nie był większy', () => {
    const { pozycje } = wykaz(plyta([2.4, 2.4]), 6);
    expect(pozycje.map((p) => p.rola)).toEqual(['dolny', 'gorny', 'rozdzielczyDolny', 'rozdzielczyGorny']);
    const [dolny, , rozdzielczy] = pozycje;
    expect(dolny).toMatchObject({ od: expect.closeTo(-0.105, 9), do: expect.closeTo(4.905, 9), dlugosc: 5010, liczba: Math.ceil((6000 - 40 - 8) / 190) + 1 });
    expect(rozdzielczy).toMatchObject({ dlugosc: 5960, liczba: Math.ceil(5010 / 250) + 1 });
  });

  it('pręt dłuższy niż 12 m dzieli się na kawałki, a zakład jest w ich długości', () => {
    const { pozycje } = wykaz(plyta([2.25, 2.25, 2.25, 2.25, 2.25, 2.25]), 20.25);
    for (const rola of ['dolny', 'gorny'] as const) {
      const kawalki = pozycje.filter((p) => p.rola === rola);
      expect(kawalki).toHaveLength(2);
      expect(Math.max(...kawalki.map((p) => p.dlugosc))).toBeLessThanOrEqual(12_000);
      expect(kawalki[0]!.do - kawalki[1]!.od).toBeCloseTo(0.2, 6);
    }
    const wPoprzek = pozycje.filter((p) => p.rola === 'rozdzielczyDolny');
    expect(wPoprzek.map((p) => p.dlugosc)).toEqual([12_000, 20_210 - 12_000 + 200]);
  });

  it('masa to objętość stali, a suma według średnic daje całość', () => {
    const w = wykaz(plyta([2.4, 2.4, 2.4]), 9);
    for (const p of w.pozycje) expect(p.masa).toBeCloseTo((p.liczba * p.dlugosc * poleKola(p.srednica) * 7850) / 1e9, 6);
    expect(w.sumy.reduce((s, q) => s + q.masa, 0)).toBeCloseTo(w.masa, 9);
    expect(w.naMetrKwadratowy).toBeCloseTo(w.masa / (7.2 * 9), 9);
  });

  it('bez prętów górnych nie ma też górnych rozdzielczych', () => {
    const p = plyta([2.4]);
    const { pozycje } = wykaz({ ...p, zbrojenie: { ...p.zbrojenie, prety: p.zbrojenie.prety.filter((g) => g.polozenie === 'dol') } }, 5);
    expect(pozycje.map((q) => q.rola)).toEqual(['dolny', 'rozdzielczyDolny']);
  });

  it('krótszy pręt górny zostaje tam, gdzie go wpisano', () => {
    const p = plyta([2.4, 2.4]);
    const { pozycje } = wykaz({ ...p, zbrojenie: { ...p.zbrojenie, prety: [p.zbrojenie.prety[0]!, { ...p.zbrojenie.prety[1]!, odX: 1.6, doX: 3.2 }] } }, 5);
    expect(pozycje.find((q) => q.rola === 'gorny')).toMatchObject({ od: 1.6, do: 3.2, dlugosc: 1600 });
  });
});
