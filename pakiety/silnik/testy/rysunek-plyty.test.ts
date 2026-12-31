import { describe, expect, it } from 'vitest';
import { rysunekPlyty, type CzescRysunku, type ElementRysunku, type OpisPlyty, type PasmoPretow, type Punkt2 } from '../src/index.ts';
import { granicePodzialu } from '../src/wykaz/okno.ts';
import { prosty } from '../src/wykaz/ksztalt.ts';
import { zlozSpis } from '../src/wykaz/spis.ts';
import { losowe } from './pomoc.ts';

const PISMO = 250;

const KARTKA = { szerokosc: 27_300, wysokosc: 16_600, najwiecejCzesci: 12 };

const prostokat = (x: number, y: number, a: number, b: number): Punkt2[] => [[x, y], [x + a, y], [x + a, y + b], [x, y + b]];

interface LosowaPlyta {
  readonly opis: OpisPlyty;
  readonly pasma: readonly PasmoPretow[];
}

function losowa(ziarno: number): LosowaPlyta {
  const { los } = losowe(ziarno);
  const m = (od: number, dokad: number): number => Math.round(od + los() * (dokad - od)) * 1000;
  const [A, B] = [m(20, 60), m(12, 45)];
  const otwor = prostokat(m(3, A / 1000 - 6), m(3, B / 1000 - 6), 2000, 1500);
  const slup = prostokat(m(2, A / 1000 - 3) + 300, m(2, B / 1000 - 3) + 300, 400, 400);
  const spis = zlozSpis([{ rodzaj: 'pret', srednica: 12, gatunek: 'B500SP', ksztalt: prosty(12_000, 12), liczba: 200 }, { rodzaj: 'pret', srednica: 10, gatunek: 'B500SP', ksztalt: prosty(8000, 10), liczba: 100 }]);

  const pasma: PasmoPretow[] = [
    { nr: 1, kierunek: 'x', od: 30, do: A - 30, pierwszy: 40, ostatni: B - 40, rozstaw: 150, liczba: Math.round(B / 150) }, { nr: 2, kierunek: 'y', od: 30, do: B - 30, pierwszy: 40, ostatni: A - 40, rozstaw: 200, liczba: Math.round(A / 200) },
    { nr: 2, kierunek: 'y', od: B / 3, do: B / 3 + 2000, pierwszy: A / 4, ostatni: A / 2, rozstaw: 200, liczba: 20 },
  ];

  return { pasma, opis: { nazwa: 'Płyta', materialy: '', obrys: prostokat(0, 0, A, B), otwory: [{ naroza: otwor }], podpory: [], slupy: [slup], osie: { x: [0, A], y: [0, B] }, warstwy: [{ id: 'dol', nazwa: 'Pręty dolne', pasma }], spis, uwagi: [] } };
}

const rzut = (o: OpisPlyty): CzescRysunku => rysunekPlyty(o).narysuj({ widok: PISMO, przekroj: PISMO })[0]!;

const dlugosc = (a: Punkt2, b: Punkt2): number => Math.hypot(b[0] - a[0], b[1] - a[1]);

function dlugoscKresek(elementy: readonly ElementRysunku[], warstwa: string): number {
  return elementy.reduce((s, e) => {
    if (e.warstwa !== warstwa) return s;

    if (e.typ === 'linia') return s + dlugosc(e.a, e.b);

    if (e.typ !== 'lamana') return s;
    const punkty = e.zamknieta ? [...e.punkty, e.punkty[0]!] : e.punkty;

    return s + punkty.slice(1).reduce((d, p, i) => d + dlugosc(punkty[i]!, p), 0);
  }, 0);
}

const napisy = (c: CzescRysunku): string[] => c.elementy.flatMap((e) => (e.typ === 'tekst' ? [e.tresc] : []));

const PLYTY = Array.from({ length: 40 }, (_, i) => ({ ziarno: i + 1, ...losowa(i + 1) }));

describe('rzut podzielony na części', () => {
  it.each(PLYTY)('płyta $ziarno: części składają się na cały beton i cały słup', ({ opis }) => {
    const { czesci } = rzut(opis).podziel!(KARTKA)!;

    for (const warstwa of ['BETON', 'PODPORY']) expect(czesci.reduce((s, c) => s + dlugoscKresek(c.elementy, warstwa), 0)).toBeCloseTo(dlugoscKresek(rzut(opis).elementy, warstwa), 3);
  });

  it.each(PLYTY)('płyta $ziarno: każde pasmo jest tam, gdzie leżą jego pręty, a sztuk ma tyle, co na całej płycie', ({ opis, pasma }) => {
    const { czesci } = rzut(opis).podziel!(KARTKA)!;
    const sztuki = czesci.flatMap((c) => c.elementy.flatMap((e) => (e.typ === 'tekst' && /^\d+⌀/.test(e.tresc) ? [Number(e.tresc.split('⌀')[0])] : [])));
    expect([...new Set(sztuki)].toSorted((a, b) => a - b)).toEqual([...new Set(pasma.map((p) => p.liczba))].toSorted((a, b) => a - b));

    for (const c of czesci) expect(c.elementy.filter((e) => e.warstwa === 'PRETY_DOLNE').length, c.nazwa).toBeGreaterThanOrEqual(2);
  });

  it.each(PLYTY)('płyta $ziarno: część z marginesami mieści się na kartce', ({ opis }) => {
    const { czesci } = rzut(opis).podziel!(KARTKA)!;

    for (const { elementy, nazwa } of czesci) {
      const punkty = elementy.flatMap((e): readonly Punkt2[] => (e.typ === 'linia' ? [e.a, e.b] : e.typ === 'lamana' ? e.punkty : e.typ === 'okrag' ? [e.srodek] : [e.p]));
      const [xs, ys] = [punkty.map((p) => p[0]), punkty.map((p) => p[1])];
      expect(Math.max(...xs) - Math.min(...xs), nazwa).toBeLessThanOrEqual(KARTKA.szerokosc);
      expect(Math.max(...ys) - Math.min(...ys), nazwa).toBeLessThanOrEqual(KARTKA.wysokosc);
    }
  });

  it('sąsiednie części wskazują na siebie, a plan ma ich numery', () => {
    const { czesci, plan } = rzut({ ...losowa(1).opis, obrys: prostokat(0, 0, 45_000, 28_000), osie: { x: [0, 45_000], y: [0, 28_000] } }).podziel!(KARTKA)!;
    expect(czesci.map((c) => napisy(c).filter((t) => t.startsWith('dalej')).toSorted())).toEqual([['dalej część 2', 'dalej część 3'], ['dalej część 1', 'dalej część 4'], ['dalej część 1', 'dalej część 4'], ['dalej część 2', 'dalej część 3']]);
    expect(napisy(plan(PISMO)).filter((t) => /^\d$/.test(t))).toEqual(['1', '2', '3', '4']);
  });

  it('na kartkę mniejszą od marginesów i na za dużo części nie dzieli', () => {
    expect(rzut(losowa(1).opis).podziel!({ szerokosc: 1500, wysokosc: 1500, najwiecejCzesci: 12 })).toBeNull();
    expect(rzut(losowa(1).opis).podziel!({ ...KARTKA, najwiecejCzesci: 1 })).toBeNull();
  });
});

describe('miejsce cięcia', () => {
  it('równe części, gdy nic nie stoi na drodze', () => { expect(granicePodzialu([0, 24_000], 13_000, [])).toEqual([0, 12_000, 24_000]); });

  it('omija otwór, bliższą stroną, jeśli część zmieści się na kartce', () => {
    expect(granicePodzialu([0, 24_000], 13_000, [[11_400, 12_900]])).toEqual([0, 11_400, 24_000]);
    expect(granicePodzialu([0, 24_000], 12_100, [[11_400, 12_900]])).toEqual([0, 12_000, 24_000]);
  });
});

describe('cięcia losowe', () => {
  it.each(Array.from({ length: 60 }, (_, i) => i + 1))('układ %i: części mieszczą się na kartce i jest ich najmniej, jak się da', (ziarno) => {
    const { los } = losowe(ziarno);
    const L = 10_000 + los() * 50_000;
    const najwiecej = 8000 + los() * 12_000;
    const omijane = Array.from({ length: 4 }, () => los() * L).map((a) => [a, a + los() * 3000] as const);
    const granice = granicePodzialu([0, L], najwiecej, omijane);
    expect(granice).toHaveLength(Math.ceil(L / najwiecej) + 1);

    for (const [i, b] of granice.slice(1).entries()) {
      expect(b - granice[i]!).toBeGreaterThan(0);
      expect(b - granice[i]!).toBeLessThanOrEqual(najwiecej + 1e-6);
    }
  });
});
