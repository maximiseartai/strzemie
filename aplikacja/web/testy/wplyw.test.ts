/** Nazwy i zapis linii wpływu. Sam rachunek sprawdzają testy silnika. */
import { describe, expect, it } from 'vitest';
import { projektStartowy, RODZAJE_PODPOR, zbudujModel } from '@strzemie/silnik';
import { gdzieRozlozone, gdzieSila, miejscaRzednej, opisyWplywu, policzLinie, punktyLinii } from '../src/wykresy/wplyw.ts';

describe('o co można zapytać', () => {
  it('podpora daje tylko te reakcje, które ma: łyżwa sam moment, a utwierdzenie siłę i moment', () => {
    const p = projektStartowy();
    const [a, b] = p.belka.podpory;
    p.belka.podpory = [{ ...b!, wiezy: { ...RODZAJE_PODPOR.utwierdzeniePrzesuwneWPoprzek.wiezy } }, { ...a!, wiezy: { ...RODZAJE_PODPOR.utwierdzenie.wiezy } }];
    expect(opisyWplywu(p).map((o) => o.etykieta)).toEqual(['Moment w przekroju', 'Siła poprzeczna w przekroju', 'Reakcja A', 'Moment podpory A', 'Moment podpory B']);
  });

  it('łamana belki swobodnej ma same końce odcinków, bo linia jest prosta', () => {
    const p = projektStartowy();
    const linia = policzLinie(zbudujModel(p), opisyWplywu(p)[0]!, 2)!;
    expect(punktyLinii(linia).map((q) => q.map((v) => Math.round(v * 1e6) / 1e6))).toEqual([[0, 0], [2, 1.333333], [2, 1.333333], [6, 0]]);
  });
});

it('miejsce siły i odcinków słowami', () => {
  expect(gdzieSila({ x: 2, rzedna: 1, strona: null })).toBe('w 2,00\u202fm');
  expect(gdzieSila({ x: 2, rzedna: 1, strona: 'prawa' })).toBe('tuż za 2,00\u202fm');
  expect(gdzieSila({ x: 2, rzedna: 1, strona: 'lewa' })).toBe('tuż przed 2,00\u202fm');
  expect(gdzieRozlozone([{ od: 0, do: 6 }, { od: 12, do: 15 }])).toBe('0,00–6,00 i 12,00–15,00\u202fm');
  expect(gdzieRozlozone([{ od: 0, do: 5 }, { od: 10, do: 15 }, { od: 20, do: 25 }])).toBe('0,00–5,00, 10,00–15,00 i 20,00–25,00\u202fm');
  expect([miejscaRzednej(1), miejscaRzednej(1.5)]).toEqual([3, 2]);
});
