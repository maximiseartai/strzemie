import { wymagane } from '@strzemie/silnik/wspolne';
import { policzUklad, skalaSil, stanTeraz } from '@strzemie/uklady';
import { describe, expect, it } from 'vitest';
import { losowe } from '../../silnik/testy/pomoc.ts';
import { policz } from '../../uklady/testy/pomoc.ts';
import { nazwaCialaTarcz, niezmiennosc, obciazenieStartowe, rozwiazTarcze, SCHEMATY_TARCZ, tarczeJakoPrety, wPunkcie, type ObciazenieTarczy, type SchematTarcz } from '../src/index.ts';

const numerowane = SCHEMATY_TARCZ.map((schemat, i) => [i + 1, schemat] as const);

const dowod = (schemat: SchematTarcz) => wymagane(niezmiennosc(policz(tarczeJakoPrety(schemat, [])).model, nazwaCialaTarcz), 'dowód niezmienności');

const silyUkladu = (...dane: Parameters<typeof rozwiazTarcze>) => wymagane(rozwiazTarcze(...dane).sily, 'siły w więzach');

describe('szesnaście schematów z ćwiczeń', () => {
  it.each(numerowane)('schemat %d: więzi jest tyle co stopni swobody, a reguły dwóch i trzech tarcz dowodzą niezmienności', (_, schemat) => {
    const { liczba, stan, sily } = rozwiazTarcze(schemat, []);

    expect(liczba.wiezi).toBe(liczba.stopniSwobody);
    expect(stan).toBe('wyznaczalny');
    expect(sily).not.toBeNull();
    expect(dowod(schemat).dowiedziona).toBe(true);
  });

  it('losowe wymiary i obciążenia: siły w prętach i reakcje takie same jak w ramie, w której tarcza to sztywna gwiazda', () => {
    const r = losowe(61);
    let porownane = 0;

    for (const [nr, wzor] of numerowane) {
      for (let proba = 0; proba < 5; proba++) {
        const schemat = { ...wzor, odstepyPoziomoM: wzor.odstepyPoziomoM.map(() => r.miedzy(0.6, 4)), odstepyPionowoM: wzor.odstepyPionowoM.map(() => r.miedzy(0.6, 4)) };

        const obciazenia = schemat.tarcze.map((_, tarcza): ObciazenieTarczy => r.z<ObciazenieTarczy>([
          { rodzaj: 'sila', tarcza, xM: r.miedzy(0, 6), yM: r.miedzy(0, 6), PkN: r.miedzy(1, 20), katStopnie: r.miedzy(-180, 180) }, { rodzaj: 'moment', tarcza, xM: r.miedzy(0, 6), yM: r.miedzy(0, 6), MkNm: r.miedzy(-20, 20) },
          { rodzaj: 'ciagle', tarcza, xM: r.miedzy(0, 3), yM: r.miedzy(0, 6), dlugoscM: r.miedzy(1, 4), kierunek: r.z(['poziomo', 'pionowo']), qKNm: r.miedzy(1, 8) },
        ]));

        const nasze = rozwiazTarcze(schemat, obciazenia);
        const wynik = policzUklad(tarczeJakoPrety(schemat, obciazenia));

        if (!wynik.ok || !nasze.sily) continue;
        const rama = stanTeraz(wynik);
        const skala = skalaSil(wynik, rama);

        if (skala > 5e3) continue;

        for (const { od, do: dokad, silaKN } of nasze.sily.prety) {
          const pret = wymagane(wynik.model.numerPreta.get(`pręt ${od.nazwa}${dokad.nazwa}`), 'pręt ramy');

          expect(Math.abs(wPunkcie({ wynik, stan: rama, mnozniki: [1] }, pret, 'N', 0) - silaKN) / skala, `schemat ${nr}, pręt ${od.nazwa}${dokad.nazwa}`).toBeLessThan(1e-5);
          porownane++;
        }
      }
    }

    expect(porownane).toBeGreaterThan(150);
  });

  it.each(numerowane)('schemat %d: każda tarcza i cały układ są w równowadze', (_, schemat) => {
    const obciazenia = obciazenieStartowe(schemat);
    const sily = silyUkladu(schemat, obciazenia);
    const [Fx, Fy] = [6, -10];

    expect(sily.reakcje.reduce((s, q) => s + q.poziomoKN, 0)).toBeCloseTo(-Fx, 8);
    expect(sily.reakcje.reduce((s, q) => s + q.pionowoKN, 0)).toBeCloseTo(-Fy, 8);

    for (const [t, naTarczy] of sily.naTarcze.entries()) {
      const swoje = obciazenia.flatMap((o) => (o.rodzaj === 'sila' && o.tarcza === t ? [{ xM: o.xM, yM: o.yM, X: o.katStopnie === 0 ? o.PkN : 0, Y: o.katStopnie === -90 ? -o.PkN : 0 }] : []));
      const wszystkie = [...swoje, ...naTarczy.map((q) => ({ xM: q.punkt.xM, yM: q.punkt.yM, X: q.poziomoKN, Y: q.pionowoKN }))];

      expect(wszystkie.reduce((s, q) => s + q.X, 0)).toBeCloseTo(0, 8);
      expect(wszystkie.reduce((s, q) => s + q.Y, 0)).toBeCloseTo(0, 8);
      expect(wszystkie.reduce((s, q) => s + q.xM * q.Y - q.yM * q.X, 0)).toBeCloseTo(0, 7);
    }
  });
});

const BELKA: SchematTarcz = { odstepyPoziomoM: [2, 3], odstepyPionowoM: [1], tarcze: [{ nazwa: 'I', obrys: [[0, 0], [1, 0], [2, 0], [2, 1], [0, 1]] }], prety: [], podpory: [] };

describe('układy, które nie stoją albo mają za dużo więzi', () => {
  it('trzy równoległe pręty podporowe: liczba więzi się zgadza, a tarcza i tak odjedzie', () => {
    const { liczba, stan, sily } = rozwiazTarcze({ ...BELKA, podpory: [0, 1, 2].map((x) => ({ punkt: [x, 0], rodzaj: 'pretPionowy' })) }, []);

    expect([liczba.wiezi, liczba.stopniSwobody, stan, sily]).toEqual([3, 3, 'chwiejny', null]);
  });

  it('trzy przeguby na jednej prostej dają układ chwiejny', () => {
    const schemat: SchematTarcz = {
      odstepyPoziomoM: [2, 2], odstepyPionowoM: [1], prety: [], podpory: [{ punkt: [0, 0], rodzaj: 'przegub' }, { punkt: [2, 0], rodzaj: 'przegub' }],
      tarcze: [{ nazwa: 'I', obrys: [[0, 0], [1, 0]], otwarta: true }, { nazwa: 'II', obrys: [[1, 0], [2, 0]], otwarta: true }],
    };

    expect(rozwiazTarcze(schemat, []).stan).toBe('chwiejny');
    expect(rozwiazTarcze({ ...schemat, tarcze: [{ nazwa: 'I', obrys: [[0, 0], [1, 1]] }, { nazwa: 'II', obrys: [[1, 1], [2, 0]] }] }, []).stan).toBe('wyznaczalny');
  });

  it('dwa przeguby do podłoża to jedna więź za dużo', () => {
    const { liczba, stan } = rozwiazTarcze({ ...BELKA, podpory: [{ punkt: [0, 0], rodzaj: 'przegub' }, { punkt: [2, 0], rodzaj: 'przegub' }] }, []);

    expect([liczba.wiezi - liczba.stopniSwobody, stan]).toEqual([1, 'przesztywniony']);
  });
});

it('belka z siłą: reakcje Pb/L i Pa/L', () => {
  const sily = silyUkladu({ ...BELKA, podpory: [{ punkt: [0, 0], rodzaj: 'przegub' }, { punkt: [2, 0], rodzaj: 'pretPionowy' }] }, [{ rodzaj: 'ciagle', tarcza: 0, xM: 0, yM: 1, dlugoscM: 2, kierunek: 'poziomo', qKNm: 5 }]);

  expect(sily.reakcje.map((q) => [q.poziomoKN, q.pionowoKN])).toEqual([[0, expect.closeTo(8, 9)], [0, expect.closeTo(2, 9)]]);
});
