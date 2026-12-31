import { describe, expect, it } from 'vitest';
import { losowe } from '../../silnik/testy/pomoc.ts';
import { p, policz, PRZEGUB, uklad, w, WALEK } from '../../uklady/testy/pomoc.ts';
import { momentZWykresu, obciazenieZMomentow, odPrzyczyn, wedlugPrzyczyn, wPunkcie } from '../src/index.ts';

describe('z wykresu momentów na siłę poprzeczną i obciążenie', () => {
  it('dwa proste odcinki 3, 6 i 0 kNm na 2 i 1,5 m: V = 1,5 i −4 kN, w załamaniu siła 5,5 kN w dół', () => {
    const wynik = obciazenieZMomentow([{ xM: 0, MkNm: 3 }, { xM: 2, MkNm: 6 }, { xM: 3.5, MkNm: 0 }], [0, 0])!;

    expect(wynik.odcinki.map((q) => [q.poprzecznaOdKN, q.poprzecznaDoKN, q.ciagleKNm])).toEqual([[1.5, 1.5, 0], [-4, -4, 0]]);
    expect(wynik.silyKN.map((s) => s.P)).toEqual([-1.5, 5.5, -4]);
    expect(wynik.momentyKNm).toEqual({ poczatek: 3, koniec: 0 });
  });

  it('parabola qL²/8 to belka z obciążeniem ciągłym', () => {
    const wynik = obciazenieZMomentow([{ xM: 0, MkNm: 0 }, { xM: 4, MkNm: 0 }], [24])!;

    expect(wynik.odcinki[0]).toMatchObject({ poprzecznaOdKN: 24, poprzecznaDoKN: -24, ciagleKNm: 12 });
  });

  it('punkty w złej kolejności nie dają wykresu', () => {
    expect(obciazenieZMomentow([{ xM: 2, MkNm: 0 }, { xM: 1, MkNm: 3 }], [0])).toBeNull();
  });
});

it('losowe wykresy: obciążenie z wykresu, postawione na belce, oddaje ten sam wykres z macierzy sztywności', () => {
  const r = losowe(21);

  for (let i = 0; i < 40; i++) {
    let xM = 0;
    const punkty = Array.from({ length: 4 }, (_, k) => ({ xM: k === 0 ? 0 : (xM += r.miedzy(0.5, 3)), MkNm: r.miedzy(-20, 20) }));
    const wygiecia = [r.miedzy(-10, 10), 0, r.miedzy(-10, 10)];
    const wynik = obciazenieZMomentow(punkty, wygiecia)!;
    const nazwy = ['A', 'B', 'C', 'D'];

    const belka = policz(wedlugPrzyczyn(uklad({
      wezly: punkty.map((q, k) => w(nazwy[k]!, q.xM, 0, k === 0 ? PRZEGUB : k === 3 ? WALEK : undefined)), prety: [p('AB', 'A', 'B'), p('BC', 'B', 'C'), p('CD', 'C', 'D')],
      obciazenia: [
        ...[1, 2].map((k) => ({ rodzaj: 'silaWezla' as const, wezel: nazwy[k]!, P: wynik.silyKN[k]!.P })),
        ...wynik.odcinki.flatMap((q, k) => (q.ciagleKNm === 0 ? [] : [{ rodzaj: 'liniowe' as const, prety: [['AB', 'BC', 'CD'][k]!], x1: 0, x2: q.doM - q.odM, q1: q.ciagleKNm, q2: q.ciagleKNm }])),
        { rodzaj: 'momentWezla', wezel: 'A', M: wynik.momentyKNm.poczatek }, { rodzaj: 'momentWezla', wezel: 'D', M: -wynik.momentyKNm.koniec },
      ],
    })));

    const rachunek = odPrzyczyn(belka, ['sily']);

    wynik.odcinki.forEach((q, nr) => {
      for (const t of [0.2, 0.7]) {
        const x = t * (q.doM - q.odM);

        expect(wPunkcie(rachunek, nr, 'M', x)).toBeCloseTo(momentZWykresu(punkty, wynik, q.odM + x), 5);
        expect(wPunkcie(rachunek, nr, 'V', x)).toBeCloseTo(q.poprzecznaOdKN - q.ciagleKNm * x, 5);
      }
    });
  }
});
