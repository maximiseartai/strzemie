import { analizuj, nowyProjekt, RODZAJE_PODPOR } from '@strzemie/silnik';
import { describe, expect, it } from 'vitest';
import { utworzOsX } from '../src/os-x.ts';
import { miejsceKursora } from '../src/ui/kursor.tsx';
import { podpisyNadPodporami } from '../src/wykresy/podporowe.ts';
import { daneWykresu, ekstremum, wartosciW, WIELKOSCI, type DaneWykresu } from '../src/wykresy/serie.ts';
import { linia, pole, prostyOdcinek, przekroczenia } from '../src/wykresy/sciezki.ts';
import { ladnyZakres, podzialki, utrzymajZakres } from '../src/wykresy/skala.ts';
import { kolumnyTabeli, tekstDoSchowka, wierszeTabeli } from '../src/wykresy/wiersze.ts';

const t = (...v: number[]) => Float64Array.from(v);
const bez = (v: number) => v;

describe('skala pionowa', () => {
  it('kończy się na ładnej liczbie i zawsze zawiera zero', () => {
    const z = ladnyZakres(-97, 117, 3);
    expect(z).toEqual({ min: -100, max: 150, krok: 100 });
    expect(podzialki(z)).toEqual([-100, 0, 100]);
    expect(ladnyZakres(40, 90, 5)).toMatchObject({ min: 0, max: 90, krok: 20 });
    expect(ladnyZakres(0, 0, 4)).toEqual({ min: 0, max: 1, krok: 0.5 });
  });

  it('nie zmienia się, dopóki dane się mieszczą i zajmują co najmniej połowę', () => {
    const start = utrzymajZakres(null, 0, 200, 4);
    expect(start.max).toBe(200);
    for (const max of [190, 150, 110, 200]) expect(utrzymajZakres(start, 0, max, 4)).toBe(start);
    expect(utrzymajZakres(start, 0, 201, 4).max).toBeGreaterThan(200);
    expect(utrzymajZakres(start, 0, 60, 4).max).toBe(60);
  });

  it('ponowne podanie tych samych danych zwraca ten sam obiekt', () => {
    for (const max of [0.0713, 1.0000001, 33.3333333, 999.99999, 123456.7]) {
      const z = utrzymajZakres(null, -max / 3, max, 4);
      expect(utrzymajZakres(z, -max / 3, max, 4)).toBe(z);
    }
  });
});

describe('ścieżki', () => {
  it('podwojona stacja daje pionowy skok', () => {
    expect(linia(t(0, 2, 2, 4), t(5, 5, -3, -3), bez, bez)).toBe('M0 5L2 5L2 -3L4 -3');
  });

  it('NaN i nieskończoność przerywają linię i pole', () => {
    expect(linia(t(0, 1, 2, 3, 4), t(1, 1, Number.NaN, 2, 2), bez, bez)).toBe('M0 1L1 1M3 2L4 2');
    expect(pole(t(0, 1, 2, 3, 4), t(1, 1, Infinity, 2, 2), null, bez, bez)).toBe('M0 1L1 1L1 0L0 0ZM3 2L4 2L4 0L3 0Z');
  });

  it('przekroczenie zaczyna się dokładnie w przecięciu z granicą', () => {
    // Skutek rośnie od 0 do 10 na 10 m, granica 4: przecięcie w x = 4.
    const [p, ...reszta] = przekroczenia(t(0, 10), t(0, 10), t(4, 4), 1);
    expect(reszta).toHaveLength(0);
    expect(p).toMatchObject({ od: 4, do: 10 });
  });

  it('po ujemnej stronie i w skoku granicy liczy tak samo', () => {
    // Stały skutek -8, granica 10 do x = 3, dalej 5: przekroczony jest odcinek od 3 do 6.
    const wynik = przekroczenia(t(0, 3, 3, 6), t(-8, -8, -8, -8), t(10, 10, 5, 5), -1);
    expect(wynik).toHaveLength(1);
    expect(wynik[0]).toMatchObject({ od: 3, do: 6 });
  });

  it('podpis linii staje na pierwszym prostym odcinku, za załamaniem i skokiem', () => {
    // Załamanie o 45 stopni w x = 10, skok w x = 30, dalej prosto do 100.
    const punkty = [[0, 0], [10, 0], [30, 20], [30, 50], [60, 50], [100, 50]] as const;
    expect(prostyOdcinek(punkty, 50)).toEqual([[30, 50], [100, 50]]);
    expect(prostyOdcinek(punkty, 80)).toBeNull();
  });

  it('dwa osobne miejsca dają dwa odcinki', () => {
    expect(przekroczenia(t(0, 1, 2, 3, 4), t(5, 0, 0, 0, 5), t(2, 2, 2, 2, 2), 1).map((p) => [p.od, p.do])).toEqual([[0, 0.6], [3.4, 4]]);
  });
});

describe('odczyt', () => {
  it('między stacjami interpoluje, a w skoku podaje obie strony', () => {
    const x = t(0, 2, 2, 4);
    const V = t(10, 6, -4, -8);
    expect(wartosciW(x, V, 1)).toEqual({ lewa: 8, prawa: 8 });
    expect(wartosciW(x, V, 2)).toEqual({ lewa: 6, prawa: -4 });
    expect(wartosciW(x, V, 4)).toEqual({ lewa: -8, prawa: -8 });
  });

  it('z równych szczytów bierze pierwszy, a pustej strony nie ma', () => {
    expect(ekstremum(t(0, 1, 2, 3), t(0, 5, 5, 0), 1)).toMatchObject({ x: 1, wartosc: 5 });
    expect(ekstremum(t(0, 1), t(0, 5), -1)).toBeNull();
  });

  it('kursor staje co 10 mm i trafia w miejsca charakterystyczne', () => {
    const os = utworzOsX(6, 672); // 100 px na metr
    expect(miejsceKursora(os, os.doPx(2.313), [2.34])).toBe(2.34);
    expect(miejsceKursora(os, os.doPx(2.313), [2.4])).toBe(2.31);
  });
});

describe('tabela', () => {
  const x = t(0, 2, 2, 4);
  const dane: DaneWykresu = {
    wielkosc: 'V', x, min: t(10, 6, -4, -8), max: t(10, 6, -4, -8), obwiednia: false, przesunieta: null,
    granicaPlus: t(1200, 1200, 1200, 1200), granicaMinus: null, zredukowany: null, opis: WIELKOSCI.V,
  };
  const kolumny = kolumnyTabeli([dane]);
  const wiersze = wierszeTabeli(4, [{ x: 2, opis: 'P1' }], kolumny, x);

  it('ma wiersze co 0,1 L, a w skoku dwa', () => {
    expect(wiersze).toHaveLength(12);
    expect(wiersze.filter((w) => w.x === 2)).toMatchObject([
      { opis: 'P1, z lewej', wartosci: [6, 1200] },
      { opis: 'P1, z prawej', wartosci: [-4, 1200] },
    ]);
  });

  it('do schowka idą liczby, które arkusz rozpozna', () => {
    const wiersz = tekstDoSchowka(kolumny, wiersze).split('\n')[7];
    expect(wiersz).toBe('2,00\tP1, z prawej\t-4,0\t1200,0');
  });
});

it('szczyt nad podporą zespoloną ma w użytkowalności te same dwa podpisy co w nośności, a statyka ma sam wykres z osi', () => {
  const p = nowyProjekt();
  const L = 12;
  p.belka = {
    dlugosc: L, podpory: [0, 6, L].map((x, i) => ({
      id: 'ABC'[i]!, x, wiezy: { ...RODZAJE_PODPOR[i === 0 ? 'przegubowaNieprzesuwna' : 'przegubowaPrzesuwna'].wiezy }, blokujeSkrecanie: true, szerokosc: 400, osiadanie: 0, zespolona: true,
    })),
  };
  p.zbrojenie.prety = p.zbrojenie.prety.map((g) => ({ ...g, odX: 0, doX: L }));
  p.obciazenia = [{ id: 'g', nazwa: 'g', dzialanie: 'G', rodzaj: 'liniowe', x1: 0, x2: L, q1: 30, q2: 30, mimosrod: 0 }];
  const w = analizuj(p);
  if (!w.ok) throw new Error('statyka');
  const podpisy = (stan: Parameters<typeof daneWykresu>[2]) => {
    const d = daneWykresu('M', w.analiza, stan);
    return podpisyNadPodporami(d, utworzOsX(L, 1000), (v) => 100 - v / 5, 200).map((q) => q.nazwa);
  };
  for (const stan of ['sgn', 'charakterystyczna', 'quasiStala'] as const) expect(podpisy(stan), stan).toEqual(['w osi', 'w licu']);
  expect(podpisy('teraz')).toEqual([]);
});
