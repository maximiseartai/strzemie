import { pierwszy, wymagane } from '@strzemie/silnik/wspolne';
import { describe, expect, it } from 'vitest';
import { p, PRZEGUB, uklad, UTWIERDZENIE, w, WALEK } from '../../uklady/testy/pomoc.ts';
import { drgania, jedynkaZMetodySil, nalozenie, odPrzypadku, wPunkcie, type Drgania } from '../src/index.ts';

function policz(...[u, masy]: Parameters<typeof drgania>): Drgania {
  const wynik = drgania(u, masy);

  if (!wynik.ok) throw new Error(wynik.powod);

  return wynik.drgania;
}

describe('wykres od siły 1 pod masą policzony metodą sił', () => {
  it('belka utwierdzona i podparta, masa w środku: moment pod masą 5L/32, a w utwierdzeniu 3L/16', () => {
    const L = 8;
    const d = policz(uklad({ wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', L, 0, WALEK)], prety: [p('AB', 'A', 'B')] }), [{ punkt: { pret: 'AB', x: L / 2 }, m: 100 }]);
    const { metoda, rownania } = wymagane(jedynkaZMetodySil(d, pierwszy(d.stopnie, 'stopień')), 'metoda sił');
    const razem = nalozenie(metoda, ['sily'], rownania.X);

    expect(Math.abs(wPunkcie(razem, 0, 'M', L / 2))).toBeCloseTo((5 * L) / 32, 6);
    expect(Math.abs(wPunkcie(razem, 0, 'M', 0))).toBeCloseTo((3 * L) / 16, 6);
  });

  it('rama dwa razy niewyznaczalna: nałożenie daje ten sam wykres, którym program liczy podatności', () => {
    const rama = uklad({ wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 0, 4), w('C', 6, 4), w('D', 6, 0, PRZEGUB)], prety: [p('AB', 'A', 'B'), p('BC', 'B', 'C'), p('CD', 'C', 'D')] });
    const d = policz(rama, [{ punkt: { pret: 'BC', x: 2 }, m: 200 }, { punkt: { wezel: 'C' }, m: 100 }]);

    expect(d.stopnie.length).toBeGreaterThan(1);

    for (const s of d.stopnie) {
      const { metoda, rownania } = wymagane(jedynkaZMetodySil(d, s), 'metoda sił');
      const [zMetody, wprost] = [nalozenie(metoda, ['sily'], rownania.X), odPrzypadku(d.podstawowy, `d${s.masa}${s.kierunek}`)];

      expect(rownania.X).toHaveLength(2);

      for (const pret of d.podstawowy.model.prety) for (const x of [0, pret.L / 2, pret.L]) expect(wPunkcie(zMetody, pret.nr, 'M', x)).toBeCloseTo(wPunkcie(wprost, pret.nr, 'M', x), 4);
    }
  });

  it('w układzie wyznaczalnym metoda sił nie jest potrzebna', () => {
    const d = policz(uklad({ wezly: [w('A', 0, 0, PRZEGUB), w('B', 6, 0, WALEK)], prety: [p('AB', 'A', 'B')] }), [{ punkt: { pret: 'AB', x: 2 }, m: 100 }]);

    expect(jedynkaZMetodySil(d, pierwszy(d.stopnie, 'stopień'))).toBeNull();
  });
});
