import { wymagane } from '@strzemie/silnik/wspolne';
import type { Uklad } from '@strzemie/uklady';
import { describe, expect, it } from 'vitest';
import { losowe } from '../../silnik/testy/pomoc.ts';
import { p, PRZEGUB, uklad, UTWIERDZENIE, w, WALEK } from '../../uklady/testy/pomoc.ts';
import { nosnoscStatyczna, przygotujNosnosc, stalaNosnosc, strefyPlastyczne, wPunkcie, type Rozklad, type StrefaPlastyczna, type ZadanieGraniczne } from '../src/index.ts';

const PROSTOKAT = 2 / 3;

const odSrodka = (M: number): number => 4 * Math.sqrt((1 - M) / 2);

const graniczny = (z: ZadanieGraniczne): Rozklad => wymagane(nosnoscStatyczna(z), 'nośność graniczna').rozklad;

function strefy(u: Uklad, Mpl: number, sprezystaCzesc: number): StrefaPlastyczna[] {
  const z = przygotujNosnosc(u, u.prety.map(() => stalaNosnosc(Mpl)));

  if (!z.ok) throw new Error(z.powod);

  return strefyPlastyczne(z.zadanie, graniczny(z.zadanie), sprezystaCzesc);
}

describe('długość stref plastycznych przy obciążeniu granicznym', () => {
  it('belka swobodna z siłą w środku: L·(1 − M_el/M₀), dla prostokąta trzecia część rozpiętości', () => {
    const belka = uklad({ wezly: [w('A', 0, 0, PRZEGUB), w('B', 6, 0, WALEK)], prety: [p('AB', 'A', 'B')], obciazenia: [{ rodzaj: 'sila', prety: ['AB'], x: 3, P: 1 }] });

    const [strefa, ...inne] = strefy(belka, 40, PROSTOKAT);

    expect([strefa?.od, strefa?.do, strefa?.szczyt.x, strefa?.szczyt.MkNm]).toEqual([expect.closeTo(2, 7), expect.closeTo(4, 7), expect.closeTo(3, 7), expect.closeTo(40, 4)]);
    expect([strefa?.pret, strefa?.rozciaga, inne]).toEqual([0, 'dol', []]);
  });

  it('belka swobodna pod q: L/√k, gdzie k to współczynnik kształtu', () => {
    const belka = uklad({ wezly: [w('A', 0, 0, PRZEGUB), w('B', 6, 0, WALEK)], prety: [p('AB', 'A', 'B')], obciazenia: [{ rodzaj: 'liniowe', prety: ['AB'], x1: 0, x2: 6, q1: 1, q2: 1 }] });
    const strefa = wymagane(strefy(belka, 40, PROSTOKAT)[0], 'strefa');

    expect(strefa.do - strefa.od).toBeCloseTo(6 * Math.sqrt(1 - PROSTOKAT), 5);
    expect([strefa.szczyt.x, strefa.szczyt.MkNm]).toEqual([expect.closeTo(3, 5), expect.closeTo(40, 4)]);
  });

  it('belka utwierdzona pod q: moment to M₀ − 8·M₀·(2x/L)²·2/8, więc w środku i przy obu końcach', () => {
    const belka = uklad({ wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 8, 0, UTWIERDZENIE)], prety: [p('AB', 'A', 'B')], obciazenia: [{ rodzaj: 'liniowe', prety: ['AB'], x1: 0, x2: 8, q1: 1, q2: 1 }] });

    expect(strefy(belka, 25, PROSTOKAT).map((s) => [s.rozciaga, Number(s.od.toFixed(4)), Number(s.do.toFixed(4))])).toEqual([
      ['gora', 0, Number((4 - odSrodka(-PROSTOKAT)).toFixed(4))],
      ['dol', Number((4 - odSrodka(PROSTOKAT)).toFixed(4)), Number((4 + odSrodka(PROSTOKAT)).toFixed(4))],
      ['gora', Number((4 + odSrodka(-PROSTOKAT)).toFixed(4)), 8],
    ]);
  });

  it('losowe belki dwuprzęsłowe: strefa to dokładnie te miejsca, w których |M| przekracza M_el', () => {
    const r = losowe(21);

    for (let i = 0; i < 40; i++) {
      const [L1, L2, sprezystaCzesc, Mpl] = [r.miedzy(3, 8), r.miedzy(3, 8), r.miedzy(0.5, 0.9), r.miedzy(10, 200)];

      const belka = uklad({
        wezly: [w('A', 0, 0, r.z([PRZEGUB, UTWIERDZENIE])), w('B', L1, 0, WALEK), w('C', L1 + L2, 0, r.z([WALEK, UTWIERDZENIE]))], prety: [p('AB', 'A', 'B'), p('BC', 'B', 'C')],
        obciazenia: [{ rodzaj: 'sila', prety: ['AB'], x: r.miedzy(0.2, 0.8) * L1, P: r.miedzy(5, 50) }, { rodzaj: 'liniowe', prety: ['BC'], x1: 0, x2: L2, q1: r.miedzy(2, 20), q2: r.miedzy(2, 20) }],
      });

      const z = przygotujNosnosc(belka, belka.prety.map(() => stalaNosnosc(Mpl)));

      if (!z.ok) throw new Error(z.powod);
      const rozklad = graniczny(z.zadanie);
      const gotowe = strefyPlastyczne(z.zadanie, rozklad, sprezystaCzesc);

      expect(gotowe.length).toBeGreaterThan(0);

      for (const [pret, L] of [L1, L2].entries()) {
        for (let k = 1; k < 200; k++) {
          const x = (L * k) / 200;
          const M = wPunkcie(rozklad.rachunek, pret, 'M', x);

          if (Math.abs(Math.abs(M) / (sprezystaCzesc * Mpl) - 1) < 1e-3) continue;

          const wStrefie = gotowe.find((s) => s.pret === pret && x > s.od && x < s.do);

          expect(wStrefie?.rozciaga ?? null, `belka ${i}, pręt ${pret}, x = ${x}`).toBe(Math.abs(M) > sprezystaCzesc * Mpl ? (M > 0 ? 'dol' : 'gora') : null);
        }
      }
    }
  });
});
