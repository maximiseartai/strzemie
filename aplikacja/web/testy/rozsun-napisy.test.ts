import { describe, expect, it } from 'vitest';

import { miejscaNapisow, type Napis, type Pole } from '../src/przemieszczenia/rysunek/rozsun-napisy.ts';

const OBRAZ: Pole = { x0: 0, x1: 400, y0: 0, y1: 200 };

const napis = (x: number, y: number, waga: Napis['waga'], szer = 40): Napis => ({ pole: { x0: x, x1: x + szer, y0: y, y1: y + 10 }, waga });

const zachodza = (a: Pole, b: Pole): boolean => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

function poRozsunieciu(napisy: readonly Napis[], zajete: readonly Pole[] = []): Pole[] {
  const miejsca = miejscaNapisow(napisy, zajete, OBRAZ);

  return napisy.flatMap((n) => {
    const miejsce = miejsca.get(n) ?? [0, 0];

    return miejsce === 'ukryty' ? [] : [{ x0: n.pole.x0 + miejsce[0], x1: n.pole.x1 + miejsce[0], y0: n.pole.y0 + miejsce[1], y1: n.pole.y1 + miejsce[1] }];
  });
}

describe('napisy z różnych części rysunku', () => {
  it('stojące osobno nie ruszają się', () => {
    const napisy = [napis(10, 10, 'liczba'), napis(100, 10, 'nazwa')];

    expect(poRozsunieciu(napisy)).toEqual(napisy.map((n) => n.pole));
  });

  it.each([1, 2, 3, 4, 5, 6])('po rozsunięciu gęstego rysunku %i żadne dwa nie leżą na sobie, a chwytany stoi', (ziarno) => {
    const los = (i: number): number => Math.abs(Math.sin(ziarno * 97 + i * 13.7));
    const chwytany = napis(180, 90, 'staly', 20);
    const napisy = [chwytany, ...Array.from({ length: 14 }, (_, i) => napis(120 + 110 * los(i), 60 + 70 * los(i + 50), i % 3 === 0 ? 'nazwa' : 'liczba', 30))];
    const pola = poRozsunieciu(napisy);

    expect(pola).toContainEqual(chwytany.pole);
    expect(pola.length).toBeGreaterThanOrEqual(11);
    expect(pola.flatMap((a, i) => pola.slice(i + 1).filter((b) => zachodza(a, b)))).toEqual([]);
  });

  it('gdy nie ma gdzie stanąć, znika nazwa, a liczba zostaje', () => {
    const [nazwa, liczba] = [napis(180, 90, 'nazwa'), napis(180, 90, 'liczba')];

    const miejsca = miejscaNapisow([nazwa, liczba], [OBRAZ], OBRAZ);

    expect([miejsca.get(nazwa), miejsca.get(liczba)]).toEqual(['ukryty', [0, 0]]);
  });
});
