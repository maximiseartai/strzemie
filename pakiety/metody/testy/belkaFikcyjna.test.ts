import { describe, expect, it } from 'vitest';
import type { Uklad } from '@strzemie/uklady';
import { losowe } from '../../silnik/testy/pomoc.ts';
import { HAK, p, PRZEGUB, uklad, UTWIERDZENIE, w, WALEK } from '../../uklady/testy/pomoc.ts';
import { belkaFikcyjna, przygotujPrzemieszczenie, ruchPunktu, wedlugPrzyczyn, type BelkaFikcyjna } from '../src/index.ts';

const EI = 10_000;

function wPunkcie(u: Uklad, pret: string, x: number): BelkaFikcyjna {
  const wynik = belkaFikcyjna(wedlugPrzyczyn(u), pret, x);

  if (!wynik) throw new Error('belka ma mieć belkę fikcyjną');

  return wynik;
}

describe('belka fikcyjna', () => {
  it('belka na dwóch podporach z siłą w środku: φ na podporze Pl²/16EI, w w środku Pl³/48EI', () => {
    const belka = uklad({ wezly: [w('A', 0, 0, PRZEGUB), w('B', 6, 0, WALEK)], prety: [p('AB', 'A', 'B')], obciazenia: [{ rodzaj: 'sila', prety: ['AB'], x: 3, P: 20 }] });
    const srodek = wPunkcie(belka, 'AB', 3);

    expect(srodek.reakcjeZLewej).toEqual([{ wezel: 'A', xM: 0, razyEI: expect.closeTo((20 * 6 ** 2) / 16, 6) }]);
    expect(srodek.momentRazyEI).toBeCloseTo((20 * 6 ** 3) / 48, 6);
    expect(srodek.poprzecznaRazyEI).toBeCloseTo(0, 6);
  });

  it('wspornik z momentem na końcu i dwiema sztywnościami: utwierdzenie przechodzi na wolny koniec', () => {
    const belka = uklad({
      typy: [{ EI }, { EI: EI / 2 }], wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 1.5, 0), w('C', 3, 0)], prety: [p('AB', 'A', 'B'), p('BC', 'B', 'C', { przekroj: '2' })], obciazenia: [{ rodzaj: 'momentWezla', wezel: 'C', M: 12 }],
    });

    const wC = wPunkcie(belka, 'BC', 1.5);

    expect(wC.uklad.wezly.map((q) => q.podpora?.wiezy.wokolZ ?? 'wolny')).toEqual(['wolny', 'wolny', 'zablokowany']);
    expect(Math.abs(wC.poprzecznaRazyEI) / wC.EI).toBeCloseTo((12 * 1.5) / EI + (12 * 1.5) / (EI / 2), 9);
    expect(wC.reakcjeZLewej).toEqual([]);
  });

  it('belka niewyznaczalna nie ma sztywnej belki fikcyjnej', () => {
    const belka = uklad({ wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 5, 0, WALEK)], prety: [p('AB', 'A', 'B')], obciazenia: [{ rodzaj: 'liniowe', prety: ['AB'], x1: 0, x2: 5, q1: 8, q2: 8 }] });

    expect(belkaFikcyjna(wedlugPrzyczyn(belka), 'AB', 2)).toBeNull();
  });
});

const UKLADY = [
  [PRZEGUB, WALEK, undefined, null], [UTWIERDZENIE, undefined, undefined, null], [undefined, PRZEGUB, WALEK, null], [PRZEGUB, undefined, WALEK, null], [UTWIERDZENIE, undefined, WALEK, 1],
] as const;

it('losowe belki: siła poprzeczna i moment belki fikcyjnej to obrót i ugięcie z macierzy sztywności', () => {
  const r = losowe(17);

  for (let i = 0; i < 100; i++) {
    const [podporaA, podporaB, podporaC, przegub] = UKLADY[i % UKLADY.length]!;
    const [a, b] = [r.miedzy(1, 4), r.miedzy(1, 4)];

    const belka = uklad({
      typy: [{ EI }, { EI: EI * r.miedzy(0.5, 3) }], wezly: [w('A', 0, 0, podporaA), w('B', a, 0, podporaB), w('C', a + b, 0, podporaC)],
      prety: [p('AB', 'A', 'B', przegub === null ? {} : { koniecDo: HAK }), p('BC', 'B', 'C', { przekroj: '2' })],
      obciazenia: [
        { rodzaj: 'sila', prety: ['AB'], x: r.miedzy(0.1, 0.9) * a, P: r.miedzy(-30, 30) }, { rodzaj: 'liniowe', prety: ['BC'], x1: 0, x2: b, q1: r.miedzy(0, 10), q2: r.miedzy(0, 10) }, { rodzaj: 'momentWezla', wezel: 'C', M: r.miedzy(-20, 20) },
      ],
    });

    const [pret, L] = i % 2 === 0 ? ['AB', a] as const : ['BC', b] as const;
    const x = r.miedzy(0.1, 0.9) * L;
    const fikcyjna = wPunkcie(belka, pret, x);
    const zadanie = przygotujPrzemieszczenie(belka, { pret, x });

    if (!zadanie.ok) throw new Error('belka ma stać');

    const zLewej = fikcyjna.ciezary.filter((q) => q.xM < fikcyjna.xM);

    const [suma, moment] = [
      fikcyjna.reakcjeZLewej.reduce((s, q) => s + q.razyEI, 0) - zLewej.reduce((s, q) => s + q.razyEI, 0),
      fikcyjna.momentUtwierdzenia + fikcyjna.reakcjeZLewej.reduce((s, q) => s + q.razyEI * (fikcyjna.xM - q.xM), 0) - zLewej.reduce((s, q) => s + q.razyEI * (fikcyjna.xM - q.xM), 0),
    ];

    expect(fikcyjna.poprzecznaRazyEI / fikcyjna.EI, `belka ${i}`).toBeCloseTo(ruchPunktu(zadanie, ['sily'], 'obrot'), 7);
    expect(fikcyjna.momentRazyEI / fikcyjna.EI, `belka ${i}`).toBeCloseTo(ruchPunktu(zadanie, ['sily'], 'pionowo'), 7);
    expect(suma, `belka ${i}`).toBeCloseTo(fikcyjna.poprzecznaRazyEI, 4);
    expect(moment, `belka ${i}`).toBeCloseTo(fikcyjna.momentRazyEI, 4);
  }
});
