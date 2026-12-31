import { describe, expect, it } from 'vitest';
import { analizuj, Liczba, sladObliczen, zrodlaKroku, type Projekt } from '../src/index.ts';
import { g, krok, losowaBelka, q, rownomiernie, swieciTylkoToCoZmienia, tekstDajeWynik, w, zDodatkowymiPretami } from './droga-belki.ts';
import { liniowe, przegubowe } from './pomoc.ts';

type Przypadek = readonly [nazwa: string, projekt: Projekt, maByc: readonly string[]];

const PRZYPADKI: readonly Przypadek[] = [
  ['w przęśle', losowaBelka(17), ['Przekrój w przęśle']],
  ['pod siłą, z półką szerszą niż współpracująca', losowaBelka(29), ['Przekrój pod obciążeniem', 'b_{eff}']],
  ['w odległości a_l od końca dodatkowych prętów', zDodatkowymiPretami(losowaBelka(3)), ['Przekrój w odległości a_l od sprawdzanego przekroju', 'Przekrój na końcu prętów dolnych', 'Zasięg ukośnej rysy a_l']],
  ['między osią a licem podpory', losowaBelka(14), ['Przekrój między lewym licem a osią podpory B']],
];

describe('droga zginania belki, od wykorzystania do danych', () => {
  it.each(PRZYPADKI)('moment %s: zmienia się dokładnie to, co świeci', (_, projekt, maByc) => {
    swieciTylkoToCoZmienia(projekt, maByc);
  });

  it.each(PRZYPADKI)('moment %s: podstawienie policzone z tekstu daje wynik kroku', (_, projekt) => {
    tekstDajeWynik(projekt);
  });

  it('rozkłada się na współczynniki i momenty charakterystyczne: belka swobodna, 1,35 · g·l²/8 + 1,5 · q·l²/8', () => {
    const MEd = krok(rownomiernie(6, przegubowe([0, 6])), 'M_{Ed}');

    expect(MEd.wynik).toBeCloseTo(((1.35 * g + 1.5 * q) * 6 ** 2) / 8, 6);
    expect(MEd.podstawienie).toBe(String.raw`1{,}35 \cdot 45{,}00 + 1{,}50 \cdot 36{,}00`);
    expect(MEd.opis).toContain('Wypada w przęśle, w x = 3,00 m.');
  });

  it('przy końcu dodatkowych prętów bierze moment w·x·(l - x)/2 z odległości a_l, 9.2.1.3(2)', () => {
    const L = 6;
    const projekt = zDodatkowymiPretami(rownomiernie(L, przegubowe([0, L])));
    const MEd = krok(projekt, 'M_{Ed}');
    const przekroj = (zrodlaKroku(MEd) ?? []).flatMap((l) => (l instanceof Liczba && l.pochodzenie.rodzaj === 'rachunek' && l.pochodzenie.nazwa.startsWith('Przekrój w odległości') ? [l.wartosc] : []));

    expect(przekroj).toHaveLength(1);

    for (const x of przekroj) expect(MEd.wynik / ((w * x * (L - x)) / 2)).toBeCloseTo(1, 3);

    expect(MEd.opis).toContain('Wypada w odległości a_l od sprawdzanego przekroju');
  });

  it('w sytuacji wyjątkowej obciążenia stałe i wyjątkowe wchodzą z 1,00, a użytkowe z ψ, EN 1990, 6.4.3.3 (6.11)', () => {
    const projekt = rownomiernie(6, przegubowe([0, 6]), [liniowe('a', 'wyjatkowe', 40, 0, 6)]);
    const analiza = analizuj(projekt);
    const MEd = analiza.ok ? sladObliczen(analiza, 'zginanie').find((k) => k.symbol === 'M_{Ed}') : undefined;

    expect(MEd?.podstawienie).toBe(String.raw`1{,}00 \cdot 45{,}00 + 0{,}50 \cdot 36{,}00 + 1{,}00 \cdot 180{,}00`);
    expect(MEd?.wynik).toBeCloseTo(((10 + 0.5 * 8 + 40) * 6 ** 2) / 8, 6);
  });
});
