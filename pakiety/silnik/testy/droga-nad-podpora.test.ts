import { describe, expect, it } from 'vitest';
import { droga, Liczba, type Projekt } from '../src/index.ts';
import { krok, losowaBelka, NAD_PODPORA, rownomiernie, swieciTylkoToCoZmienia, symboleDrogi, szerokiSlup, tekstDajeWynik, w, W_LICU, W_OSI } from './droga-belki.ts';
import { przegubowe, utwierdzona } from './pomoc.ts';

type Przypadek = readonly [nazwa: string, projekt: Projekt, maByc: readonly string[]];

const PRZYPADKI: readonly Przypadek[] = [
  ['w licu słupa', losowaBelka(2), ['Przekrój w lewym licu podpory B', W_OSI, W_LICU, NAD_PODPORA]],
  ['w licu szerokiego słupa, z 65% pełnego utwierdzenia', szerokiSlup(), ['Przekrój w prawym licu podpory B, przy pełnym utwierdzeniu', 'Moment w licu przy pełnym utwierdzeniu', NAD_PODPORA]],
  ['nad podporą, z prętem zakotwionym w części', losowaBelka(39), ['Przekrój nad podporą B', 'Pole pręta zakotwionego', W_OSI, NAD_PODPORA, 'Reakcja podpory B w tym samym układzie', 'Szerokość podpory B']],
  ['nad podporą, na której największa reakcja pochodzi z innego układu obciążeń', losowaBelka(65), [W_OSI, NAD_PODPORA, 'Reakcja podpory']],
];

describe('droga momentu nad podporą, od osi do przyjętego', () => {
  it.each(PRZYPADKI)('moment %s: zmienia się dokładnie to, co świeci', (_, projekt, maByc) => {
    swieciTylkoToCoZmienia(projekt, maByc);
  });

  it.each(PRZYPADKI)('moment %s: podstawienie policzone z tekstu daje wynik kroku', (_, projekt) => {
    tekstDajeWynik(projekt);
  });

  it('nad podporą, na której belka leży: M_oś = w·l²/8, reakcja 1,25·w·l i ścięty szczyt F·t/8, 5.3.2.2(4)', () => {
    const projekt = rownomiernie(12, przegubowe([0, 6, 12], { szerokosc: 300 }));
    const [wOsi, F] = [(w * 6 ** 2) / 8, 1.25 * w * 6];

    expect(krok(projekt, W_OSI).podstawienie).toBe(String.raw`1{,}35 \cdot 45{,}00 + 1{,}50 \cdot 36{,}00`);
    expect(krok(projekt, NAD_PODPORA).podstawienie).toBe(String.raw`114{,}75 - \frac{191{,}25 \cdot 0{,}300}{8}`);
    expect(krok(projekt, NAD_PODPORA).wynik).toBeCloseTo(wOsi - (F * 0.3) / 8, 6);
    expect(symboleDrogi(projekt)).toEqual([W_OSI, NAD_PODPORA, 'M_{Ed}']);
  });

  it('nad podporą zespoloną: moment w licu z równowagi i 65% z w·l²/8 na przęśle w świetle, 5.3.2.2(3)', () => {
    const projekt = rownomiernie(12, przegubowe([0, 6, 12], { szerokosc: 300, zespolona: true }));
    const wLicu = w * (6 ** 2 / 8 - 0.625 * 6 * 0.15 + 0.15 ** 2 / 2);

    expect(krok(projekt, W_LICU).podstawienie).toBe(String.raw`\max(1{,}35 \cdot 39{,}49 + 1{,}50 \cdot 31{,}59; 100{,}69)`);
    expect(krok(projekt, W_LICU).wynik).toBeCloseTo(wLicu, 6);
    expect((w * (6 - 0.3) ** 2) / 8).toBeCloseTo(103.56, 2);
    expect(krok(projekt, NAD_PODPORA).podstawienie).toBe(String.raw`\max(100{,}69; 0{,}65 \cdot 103{,}56)`);
    expect(symboleDrogi(projekt)).toEqual([W_LICU, NAD_PODPORA, 'M_{Ed}']);
  });

  it('między dwoma wspornikami nie ma przęsła, które można utwierdzić, więc zostaje moment w licu w·(l - t/2)²/2', () => {
    const projekt = rownomiernie(4, przegubowe([2], { szerokosc: 300 }).map(utwierdzona));

    expect(krok(projekt, NAD_PODPORA).wynik).toBeCloseTo((w * (2 - 0.15) ** 2) / 2, 6);
    expect(krok(projekt, NAD_PODPORA).podstawienie).toBe(String.raw`\max(43{,}64; 0{,}65 \cdot 0{,}00)`);
    expect(droga(Liczba.zKroku(krok(projekt, 'M_{Ed}'))).urwana).toEqual([]);
  });
});
