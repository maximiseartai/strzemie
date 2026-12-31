import { describe, expect, it } from 'vitest';
import type { Uklad } from '@strzemie/uklady';
import { KIERUNKI_KAMERY, PIERWSZA, rzut, type Kamera } from '../src/kamera/rzut.ts';
import { spodekProstopadlej, ukosneWzgledem } from '../src/uklad/kierunki.ts';
import { dodajPret, miedzy, odleglosc, pustyUklad, type Os, type Punkt } from '@strzemie/edycja/uklad';
import { nazwyWezlow } from '../src/uklad/nazwy.ts';
import { traf, type Warunki } from '../src/uklad/przyciaganie.ts';
import { rozmiesc } from '../src/uklad/rozmieszczenie.ts';
import { ZACZATKI, zbudujZaczatek, type IdZaczatku } from '@strzemie/edycja/zaczatki';

const p = (x: number, y: number, z = 0): Punkt => ({ x, y, z });

const zBoku: Kamera = { ...PIERWSZA, ...KIERUNKI_KAMERY.bok, s: 60, srodek: { x: 0, y: 0, z: 0 }, cx: 200, cy: 600 };

const warunki = (od: Punkt, plaszczyzna: Os | null = null): Warunki => ({ dotyk: false, od, blokada: null, plaszczyzna, poziom: { x: 0, y: 0, z: 0 } });

const UKOSNY = dodajPret(pustyUklad(), p(0, 0), p(3, 2)).u;

const kursor = (q: Punkt, k: Kamera = zBoku) => rzut(k)(q);

describe('pręt równoległy i prostopadły do ukośnego', () => {
  it('blisko równoległej koniec staje na niej, a mówi o tym nazwa pręta', () => {
    const cel = traf(UKOSNY, zBoku, kursor(p(3.05, 4.72)), warunki(p(1, 3.4)))!;

    expect(cel.wzgledem).toEqual({ jak: 'rownolegle', pret: 'AB' });
    expect((cel.y - 3.4) / (cel.x - 1)).toBeCloseTo(2 / 3, 2);
  });
  it('blisko prostopadłej tak samo, i to także w ścianie, na którą patrzy się z ukosa', () => {
    const cel = traf(UKOSNY, zBoku, kursor(p(5.03, 3.55)), warunki(p(6.05, 2)))!;

    expect(cel.wzgledem).toEqual({ jak: 'prostopadle', pret: 'AB' });
    expect((cel.x - 6.05) * 3 + (cel.y - 2) * 2).toBeCloseTo(0, 2);

    const k: Kamera = { ...zBoku, ...KIERUNKI_KAMERY.start };
    const zUkosa = traf(UKOSNY, k, kursor(p(3.05, 4.72), k), warunki(p(1, 3.4), 'z'))!;

    expect(zUkosa.wzgledem?.jak).toBe('rownolegle');
    expect(zUkosa.z).toBe(0);
  });
  it('na pręcie koniec łapie spodek prostopadłej, jak zastrzał z węzła na krokiew', () => {
    const od = p(3.25, 0);
    const spodek = miedzy(p(0, 0), p(3, 2), spodekProstopadlej(UKOSNY, od, 'AB')!);
    const cel = traf(UKOSNY, zBoku, kursor({ ...spodek, x: spodek.x + 0.05 }), warunki(od))!;

    expect(odleglosc(cel, spodek)).toBeLessThan(1e-6);
    expect(cel).toMatchObject({ pret: 'AB', wzgledem: { jak: 'prostopadle', pret: 'AB' } });
    expect((cel.x - od.x) * 3 + (cel.y - od.y) * 2).toBeCloseTo(0, 6);
  });
  it('kratka siatki, na której dokładnie stoi kursor, wygrywa, a pion i poziom nie mają dopisku', () => {
    expect(traf(UKOSNY, zBoku, kursor(p(4, 5)), warunki(p(1, 3.4)))).toMatchObject({ x: 4, y: 5 });
    expect(ukosneWzgledem(UKOSNY, p(1, 3), p(4, 3))).toBeNull();
    expect(ukosneWzgledem(UKOSNY, p(1, 3), p(4, 5))).toEqual({ jak: 'rownolegle', pret: 'AB' });
    expect(ukosneWzgledem(UKOSNY, p(1, 3), p(3, 0))).toEqual({ jak: 'prostopadle', pret: 'AB' });
  });
});

const nazwy = (u: Uklad, k: Kamera, zawsze: readonly string[] = []) => nazwyWezlow(u, k, rozmiesc(u, k, false), new Set(zawsze));

describe('nazwy węzłów', () => {
  it('w ramie i w kratownicy każdy węzeł ma literę obok siebie, a żadna nie leży na drugiej ani na wymiarze', () => {
    for (const id of Object.keys(ZACZATKI) as IdZaczatku[]) for (const strona of Object.values(KIERUNKI_KAMERY)) {
      const [u, k] = [zbudujZaczatek(id), { ...zBoku, ...strona }];
      const r = rozmiesc(u, k, false);
      const n = nazwy(u, k);
      const pola = [...n.map(({ x, y, wezel }) => ({ x0: x, x1: x + 9 * wezel.length, y0: y - 10, y1: y })), ...r.podpisy.filter((q) => !q.ukryty).map((q) => q.pole)];

      for (const [i, a] of pola.slice(0, n.length).entries()) for (const [j, b] of pola.entries()) expect(i === j || a.x1 <= b.x0 || b.x1 <= a.x0 || a.y1 <= b.y0 || b.y1 <= a.y0, `${id}: ${n[i]!.wezel}`).toBe(true);

      for (const { wezel, x, y } of n) expect(Math.hypot(x - r.wezly.get(wezel)![0], y - r.wezly.get(wezel)![1])).toBeLessThan(32);
    }

    expect(nazwy(zbudujZaczatek('rama'), zBoku).map((q) => q.wezel).toSorted()).toEqual(['A', 'B', 'C', 'D']);
  });
  it('gdy jest gęsto, litery znikają, a zaznaczony węzeł zostawia swoją', () => {
    const [u, daleko] = [zbudujZaczatek('rama3d'), { ...zBoku, ...KIERUNKI_KAMERY.start, s: 3 }];

    expect(nazwy(u, daleko).length).toBeLessThan(u.wezly.length / 2);
    expect(nazwy(u, daleko, ['C']).map((q) => q.wezel)).toContain('C');
  });
  it('z dwóch węzłów w jednym miejscu ekranu nazwę ma bliższy', () => {
    const u = zbudujZaczatek('rama3d');
    const blizsze = Math.max(...u.wezly.map((w) => w.z));

    for (const { wezel } of nazwy(u, zBoku)) expect(u.wezly.find((w) => w.id === wezel)!.z).toBeCloseTo(blizsze);

  });
});
