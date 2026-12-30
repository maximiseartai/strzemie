import { describe, expect, it } from 'vitest';
import { poleKsztaltu, type Punkt, type Tarcza } from '../src/index.ts';
import { zbudujSiatke, type Siatka } from '../src/siatka/index.ts';
import { szukacz } from '../src/siatka/miejsce.ts';
import { belkaSciana, okno, plyta, prostokat, tarcza } from './pomoc.ts';

function miary({ x, y, trojkaty }: Siatka): { pole: number; najmniejszyKat: number } {
  let [pole, najmniejszyKat] = [0, 180];
  for (let t = 0; t < trojkaty.length; t += 3) {
    const v = [0, 1, 2].map((i): Punkt => ({ x: x[trojkaty[t + i]!]!, y: y[trojkaty[t + i]!]! })) as [Punkt, Punkt, Punkt];
    v.forEach((a, i) => {
      const [b, c] = [v[(i + 1) % 3]!, v[(i + 2) % 3]!];
      const [iloczyn, skalarny] = [(b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x), (b.x - a.x) * (c.x - a.x) + (b.y - a.y) * (c.y - a.y)];
      if (i === 0) pole += iloczyn / 2;
      najmniejszyKat = Math.min(najmniejszyKat, (Math.atan2(iloczyn, skalarny) * 180) / Math.PI);
    });
  }
  return { pole, najmniejszyKat };
}

const KSZTALTY: Record<string, Tarcza> = {
  'z oknem': belkaSciana({ otwory: [okno(2, 1, 1.5, 1.2)] }),
  'z wąskim nadprożem': belkaSciana({ otwory: [okno(1.5, 0.6, 2.4, 2.25)] }),
  'narożnik wklęsły': belkaSciana({ obrys: [{ id: 'dol', x: 0, y: 0 }, { id: 'b', x: 6, y: 0 }, { id: 'c', x: 6, y: 1.5 }, { id: 'd', x: 2.5, y: 1.5 }, { id: 'gora', x: 2.5, y: 4 }, { id: 'f', x: 0, y: 4 }] }),
  'ostry róg': tarcza({ obrys: [{ id: 'dol', x: 0, y: 0 }, { id: 'b', x: 6, y: 0 }, { id: 'c', x: 0, y: 2 }], podpory: [], obciazenia: [] }),
  'obrys w drugą stronę': tarcza({ obrys: prostokat(5, 3).toReversed(), podpory: [], obciazenia: [] }),
};

describe('siatka', () => {
  it.each(Object.entries(KSZTALTY))('%s: pokrywa cały beton trójkątami bez ostrych kątów', (nazwa, p) => {
    const { pole, najmniejszyKat } = miary(zbudujSiatke(p));
    expect(pole).toBeCloseTo(poleKsztaltu(p), 9);
    // Kąta z obrysu nie da się poprawić.
    expect(najmniejszyKat).toBeGreaterThan(nazwa === 'ostry róg' ? 17 : 20);
  });

  it('otwór przeciągany przez ścianę nigdy nie psuje siatki, także gdy jego naroża stają w jednej linii z obrysem', () => {
    for (let i = 0; i <= 150; i++) {
      const p = belkaSciana({ otwory: [okno(0.05 + 0.025 * i, 0.1 + 0.01 * i, 1.5, 1.2)] });
      const { pole, najmniejszyKat } = miary(zbudujSiatke(p));
      expect(pole).toBeCloseTo(poleKsztaltu(p), 9);
      expect(najmniejszyKat).toBeGreaterThan(15);
    }
  });

  it('węzły koła leżą na kole, także środki boków', () => {
    const s = zbudujSiatke(tarcza({ obrys: prostokat(6, 4), otwory: [{ id: 'O', ksztalt: 'kolo', x: 3, y: 2, r: 0.4 }], podpory: [], obciazenia: [] }));
    const kolo = s.brzeg[4]!;
    expect(kolo.length).toBeGreaterThan(20);
    for (const b of kolo) for (const w of [b.a, b.srodek, b.b]) expect(Math.hypot(s.x[w]! - 3, s.y[w]! - 2)).toBeCloseTo(0.4, 12);
  });

  it('podpora zaczyna się i kończy w węźle', () => {
    const s = zbudujSiatke(belkaSciana());
    const granice = s.brzeg[0]!.flatMap((b) => [b.od, b.do]);
    for (const x of [0.4, 5]) expect(Math.min(...granice.map((g) => Math.abs(g - x)))).toBeLessThan(1e-9);
  });

  it('ściana pod płytą biegnie po bokach trójkątów, a w otworze się przerywa', () => {
    const s = zbudujSiatke(plyta({ obrys: prostokat(8, 6), otwory: [okno(3, 2, 2, 1.5)], obciazenia: [], podpory: [{ id: 'W', rodzaj: 'linia', a: { x: 0, y: 2.7 }, b: { x: 8, y: 2.7 }, ugiecie: 'zablokowany' }] }));
    const boki = s.linie.get('W')!;
    expect(boki.reduce((suma, b) => suma + b.do - b.od, 0)).toBeCloseTo(6, 9);
    for (const b of boki) expect(s.y[b.a]).toBeCloseTo(2.7, 6);
  });

  it('znajduje trójkąt pod punktem i nie znajduje go w otworze', () => {
    const s = zbudujSiatke(KSZTALTY['z oknem']!);
    const znajdz = szukacz(s);
    const m = znajdz(1.234, 0.567)!;
    const wspolrzedna = (os: Float64Array) => m.l.reduce((suma, l, i) => suma + l * os[s.trojkaty[3 * m.t + i]!]!, 0);
    expect([wspolrzedna(s.x), wspolrzedna(s.y)]).toEqual([expect.closeTo(1.234, 9), expect.closeTo(0.567, 9)]);
    expect(znajdz(2.7, 1.5)).toBeNull();
    expect(znajdz(-1, 1)).toBeNull();
  });
});
