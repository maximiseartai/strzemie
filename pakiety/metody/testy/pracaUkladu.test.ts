import { describe, expect, it } from 'vitest';
import { policzUklad, type Uklad } from '@strzemie/uklady';
import { losowyUklad } from '../../uklady/testy/losowy-uklad.ts';
import { p, PRZEGUB, trzyma, uklad, UTWIERDZENIE, w, WALEK } from '../../uklady/testy/pomoc.ts';
import { pracaUkladu, wedlugPrzyczyn, type PracaUkladu } from '../src/index.ts';

function praca(u: Uklad): PracaUkladu {
  const wynik = policzUklad(wedlugPrzyczyn(u));

  if (!wynik.ok) throw new Error(wynik.uwagi[0]!.tresc);

  return pracaUkladu(wynik);
}

describe('praca siły na przemieszczeniu, które sama wywołała', () => {
  it.each([
    ['belka 4 m, 120 kN w środku, E = 210 GPa, I = 2256 cm⁴: P²l³/96EI', 120, 4, 210e6 * 2256e-8, 'srodek', 96],
    ['wspornik 2 m, 60 kN na końcu, I = 3642 cm⁴: P²l³/6EI', 60, 2, 210e6 * 3642e-8, 'koniec', 6],
  ] as const)('%s', (_, P, l, EI, gdzie, dzielnik) => {
    const typy = [{ EI }];

    const belka = gdzie === 'srodek' ? uklad({ typy, wezly: [w('A', 0, 0, PRZEGUB), w('K', l / 2, 0), w('B', l, 0, WALEK)], prety: [p('AK', 'A', 'K'), p('KB', 'K', 'B')], obciazenia: [{ rodzaj: 'silaWezla', wezel: 'K', P }] })
      : uklad({ typy, wezly: [w('A', 0, 0, UTWIERDZENIE), w('K', l, 0)], prety: [p('AK', 'A', 'K')], obciazenia: [{ rodzaj: 'silaWezla', wezel: 'K', P }] });

    const { sily, zewnetrznaKJ, wewnetrznaKJ } = praca(belka);

    expect(sily.map(({ gdzie: wezel, rodzaj, obciazenie }) => [wezel, rodzaj, obciazenie])).toEqual([['K', 'sila', P]]);
    expect(zewnetrznaKJ).toBeCloseTo((P ** 2 * l ** 3) / (dzielnik * EI), 6);
    expect(wewnetrznaKJ).toBeCloseTo(zewnetrznaKJ, 6);
  });

  it('obciążenie ciągłe na belce: q²l⁵/240EI, a moment na końcu: M²l/6EI', () => {
    const wezly = [w('A', 0, 0, PRZEGUB), w('B', 5, 0, WALEK)];
    const prety = [p('AB', 'A', 'B')];

    expect(praca(uklad({ wezly, prety, obciazenia: [{ rodzaj: 'liniowe', prety: ['AB'], x1: 0, x2: 5, q1: 12, q2: 12 }] })).zewnetrznaKJ).toBeCloseTo((12 ** 2 * 5 ** 5) / (240 * 10_000), 6);
    expect(praca(uklad({ wezly, prety, obciazenia: [{ rodzaj: 'momentWezla', wezel: 'B', M: 30 }] })).zewnetrznaKJ).toBeCloseTo((30 ** 2 * 5) / (6 * 10_000), 6);
  });
});

it('sprężyna pod belką bierze swoją część energii: R²/2k', () => {
  const { energia, zewnetrznaKJ } = praca(uklad({
    wezly: [w('A', 0, 0, PRZEGUB), w('K', 2, 0), w('B', 4, 0, trzyma({ y: 500 }))], prety: [p('AK', 'A', 'K'), p('KB', 'K', 'B')], obciazenia: [{ rodzaj: 'silaWezla', wezel: 'K', P: 24 }],
  }));

  expect(energia.map((q) => q.od)).toEqual(['zginanie', 'sprezyny']);
  expect(energia[1]!.kJ).toBeCloseTo(12 ** 2 / (2 * 500), 9);
  expect(energia[0]!.kJ + energia[1]!.kJ).toBeCloseTo(zewnetrznaKJ, 6);
});

it('losowe ramy i kratownice: praca sił na ruchu węzłów jest równa energii z wykresów', () => {
  let [policzone, ciagle, momenty] = [0, 0, 0];

  for (let ziarno = 1; policzone < 120; ziarno++) {
    const wynik = policzUklad(wedlugPrzyczyn(losowyUklad(ziarno, { przestrzen: false, kratownica: ziarno % 6 === 0 })));

    if (!wynik.ok) continue;

    const { sily, zewnetrznaKJ, wewnetrznaKJ } = pracaUkladu(wynik);
    expect(Math.abs(zewnetrznaKJ - wewnetrznaKJ), `ziarno ${ziarno}`).toBeLessThanOrEqual(1e-6 * wewnetrznaKJ);
    ciagle += Number(sily.some((q) => q.rodzaj === 'ciagle'));
    momenty += Number(sily.some((q) => q.rodzaj === 'moment'));
    policzone++;
  }

  expect(ciagle).toBeGreaterThan(30);
  expect(momenty).toBeGreaterThan(20);
});
