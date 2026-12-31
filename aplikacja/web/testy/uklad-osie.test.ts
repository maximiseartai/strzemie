import { describe, expect, it } from 'vitest';
import { KIERUNKI_KAMERY, PIERWSZA, rzut, type Kamera } from '../src/kamera/rzut.ts';
import { pustyUklad, type Punkt } from '@strzemie/edycja/uklad';
import { naRozstawy, nazwaOsi, osieNaRysunku, osieZeSlupow, polaKolek, rozstawy, zRozstawow, type OsieKonstrukcyjne } from '../src/uklad/osie.ts';
import { nazwyWezlow } from '../src/uklad/nazwy.ts';
import { rozmiesc } from '../src/uklad/rozmieszczenie.ts';
import { poleNachodzi } from '../src/ui/etykiety.ts';
import { traf, type Warunki } from '../src/uklad/przyciaganie.ts';
import { zbudujZaczatek } from '@strzemie/edycja/zaczatki';

const OSIE: OsieKonstrukcyjne = { x: [0, 5.4, 10.8], z: [0, -4.2] };

const zUkosa: Kamera = { ...PIERWSZA, ...KIERUNKI_KAMERY.start, s: 60, srodek: { x: 0, y: 0, z: 0 }, cx: 600, cy: 500 };

const warunki = (od: Punkt | null, osie: OsieKonstrukcyjne | null): Warunki => ({ dotyk: false, od, blokada: null, plaszczyzna: null, poziom: { x: 0, y: 0, z: 0 }, osie });

const nazwy = (strona: keyof typeof KIERUNKI_KAMERY) => osieNaRysunku(pustyUklad(), { ...zUkosa, ...KIERUNKI_KAMERY[strona] }, OSIE).map((o) => o.nazwa);

describe('osie konstrukcyjne', () => {
  it('czyta rozstawy tak, jak się je pisze na rysunku, a złego zapisu nie zgaduje', () => {
    expect(rozstawy('2×5 4')).toEqual([5, 5, 4]);
    expect(rozstawy('3 x 6,5; 4')).toEqual([6.5, 6.5, 6.5, 4]);
    expect(rozstawy('')).toEqual([]);

    for (const zle of ['pięć', '2×', '0', '-3', '2×0', '60×5']) expect(rozstawy(zle), zle).toBeNull();
  });
  it('zapisuje je z powrotem tak samo, w głąb liczy od czytelnika', () => {
    for (const tekst of ['2×5 4', '6', '3×5,4', '4 2×6 4']) expect(naRozstawy(zRozstawow(tekst, 'x')!)).toBe(tekst);

    expect(zRozstawow('4 4', 'z')).toEqual([0, -4, -8]);
    expect(zRozstawow('5', 'x', 2)).toEqual([2, 7]);
  });
  it('w prawo idą cyfry, w głąb litery, bez Q i V, które mylą się z O i U', () => {
    expect([nazwaOsi('x', 0), nazwaOsi('x', 11), nazwaOsi('z', 0), nazwaOsi('z', 16)]).toEqual(['1', '12', 'A', 'R']);
  });
  it('z gotowej ramy bierze osie słupów', () => expect(osieZeSlupow(zbudujZaczatek('rama3d'))).toEqual({ x: [0, 6], z: [0, -4] }));
  it('kursor staje dokładnie na skrzyżowaniu osi, choć nie ma go na siatce', () => {
    const gdzie = rzut(zUkosa)({ x: 5.48, y: 0, z: -4.12 });

    expect(traf(pustyUklad(), zUkosa, gdzie, warunki(null, OSIE))).toMatchObject({ x: 5.4, y: 0, z: -4.2 });
    expect(traf(pustyUklad(), zUkosa, gdzie, warunki(null, null))).not.toMatchObject({ x: 5.4 });
  });
  it('pręt prowadzony wzdłuż osi X też zatrzymuje się na następnej osi', () => {
    expect(traf(pustyUklad(), zUkosa, rzut(zUkosa)({ x: 5.45, y: 0, z: 0 }), warunki({ x: 0, y: 0, z: 0 }, OSIE))).toMatchObject({ x: 5.4, y: 0, z: 0, os: 'x' });
  });
  it('litera węzła omija kółko osi', () => {
    const u = zbudujZaczatek('rama3d');

    for (const s of [20, 40, 70]) {
      const k = { ...zUkosa, s };
      const kolka = polaKolek(u, k, osieZeSlupow(u), true);

      for (const { x, y } of nazwyWezlow(u, k, rozmiesc(u, k, true), new Set(), kolka)) expect(kolka.some((p) => poleNachodzi(p, { x0: x, x1: x + 9, y0: y - 10, y1: y })), `${s} px/m`).toBe(false);
    }
  });
  it('z boku widać tylko osie 1, 2 i 3, z góry i z ukosa wszystkie', () => {
    expect([nazwy('bok'), nazwy('przod'), nazwy('gora'), nazwy('start')]).toEqual([['1', '2', '3'], ['A', 'B'], ['1', '2', '3', 'A', 'B'], ['1', '2', '3', 'A', 'B']]);
  });
});
