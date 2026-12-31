import { wymagane } from '@strzemie/silnik/wspolne';
import type { Uklad } from '@strzemie/uklady';
import { describe, expect, it } from 'vitest';
import { losowe } from '../../silnik/testy/pomoc.ts';
import { HAK, p, PRZEGUB, uklad, UTWIERDZENIE, w, WALEK } from '../../uklady/testy/pomoc.ts';
import { iloczynSkalarny } from '@strzemie/uklady/macierze';
import { ramaZZajec } from './losowe-ramy.ts';
import { drganiaZMasa, podzielPrety, pretCalosci, ruchElementu, type DrganiaZMasa } from '../src/index.ts';

const FORMULARZ = 'http://michal.guminiak.pracownik.put.poznan.pl, dynamika ram, wersja komputerowa';

function policz(u: Uklad, mi: (pret: string) => number, ilePostaci?: number): DrganiaZMasa {
  const wynik = drganiaZMasa(u, mi, ilePostaci);

  if (!wynik.ok) throw new Error(wynik.powod);

  return wynik.drgania;
}

const omegaPostaci = (d: DrganiaZMasa, nr: number): number => wymagane(d.postacie[nr], `postać ${nr + 1}`).omega;

const omegi = (d: DrganiaZMasa): number[] => d.postacie.map((q) => q.omega);

describe(`rama 3-4-5 z HEA 160 z rozwiązanego zadania, ${FORMULARZ}`, () => {
  const rama = uklad({
    wezly: [w('1', 0, 0, UTWIERDZENIE), w('2', 3, 4), w('3', 6, 4), w('4', 6, 0, UTWIERDZENIE)], typy: [{ EI: 3429.65, EA: 795400 }],
    prety: [p('I', '1', '2', { koniecDo: HAK }), p('II', '2', '3', { koniecOd: HAK }), p('III', '3', '4')],
  });

  it('pięć częstości: 68,96, 479,56, 1283,53, 1748,1 i 3539,2 rad/s', () => {
    const d = policz(rama, () => 30.46);

    expect(omegi(d)).toHaveLength(5);

    for (const [i, omega] of [68.96, 479.56, 1283.53, 1748.125, 3539.237].entries()) expect(omegaPostaci(d, i) / omega).toBeCloseTo(1, 3);
  });

  it('macierz mas po skreśleniu podpór: 66,95 i 71,71 kg w przegubie, 84,99, 75,71 i 34,23 w narożu', () => {
    const { M } = policz(rama, () => 30.46);

    for (const [i, kg] of [71.71154, 66.95398, 75.71486, 84.9979, 34.23124].entries()) expect(1000 * wymagane(M[i]?.[i], 'wyraz na przekątnej')).toBeCloseTo(kg, 0);
  });
});

const [EI, mi, L] = [2000, 50, 4];

const jednostka = Math.sqrt(EI / (mi / 1000) / L ** 4);

const swobodna = uklad({ wezly: [w('A', 0, 0, PRZEGUB), w('B', L, 0, WALEK)], typy: [{ EI }], prety: [p('AB', 'A', 'B')] });

const wspornik = uklad({ wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', L, 0)], typy: [{ EI }], prety: [p('AB', 'A', 'B')] });

describe('belki o znanych częstościach', () => {
  it('belka swobodna, jeden element: √120 i √2520 zamiast π² i 4π²', () => {
    expect(omegi(policz(swobodna, () => mi)).map((v) => v / jednostka)).toEqual([expect.closeTo(Math.sqrt(120), 6), expect.closeTo(Math.sqrt(2520), 6)]);
  });

  it('po podziale na 8 części wychodzi π², 4π² i 9π² z dokładnością do 0,1%', () => {
    const d = policz(podzielPrety(swobodna, 8), () => mi);

    for (const [i, n] of [1, 2, 3].entries()) expect(omegaPostaci(d, i) / jednostka / (n * Math.PI) ** 2).toBeCloseTo(1, 2);
  });

  it('wspornik: 3,5160 i 22,034, a jeden element daje 3,533 i 34,81', () => {
    expect(omegi(policz(wspornik, () => mi)).map((v) => v / jednostka)).toEqual([expect.closeTo(3.5327, 3), expect.closeTo(34.807, 2)]);

    const gesto = policz(podzielPrety(wspornik, 8), () => mi);

    expect(omegaPostaci(gesto, 0) / jednostka).toBeCloseTo(3.516, 3);
    expect(omegaPostaci(gesto, 1) / jednostka).toBeCloseTo(22.034, 1);
  });

  it('dwa utwierdzenia przy jednym elemencie nie zostawiają niewiadomych i program mówi, co zrobić', () => {
    const obustronna = { ...wspornik, wezly: wspornik.wezly.map((q) => ({ ...q, podpora: UTWIERDZENIE })) };

    const odmowa = drganiaZMasa(obustronna, () => mi);

    expect(odmowa.ok ? '' : odmowa.powod).toContain('postaw węzeł w środku');
    expect(omegaPostaci(policz(podzielPrety(obustronna, 8), () => mi), 0) / jednostka).toBeCloseTo(22.373, 1);
  });
});

const GAUSS = [[0.0694318442029737, 0.1739274225687269], [0.3300094782075719, 0.3260725774312731], [0.6699905217924281, 0.3260725774312731], [0.9305681557970263, 0.1739274225687269]] as const;

const masa = (pret: string): number => 20 + 15 * Number(pret);

function energiaRuchu(d: DrganiaZMasa, q: readonly number[]): number {
  return d.metoda.elementy.flatMap((e) => {
    const ruch = ruchElementu(e, q);

    return GAUSS.map(([x, waga]) => waga * e.L * (masa(e.id) / 1000) * (ruch(x * e.L).u ** 2 + ruch(x * e.L).v ** 2));
  }).reduce((s, v) => s + v, 0);
}

describe('losowe ramy', () => {
  it('tablica mas to całka z kwadratu ruchu punktów pręta, a każda postać spełnia Kq = ω²Mq', () => {
    const r = losowe(81);

    for (let i = 0; i < 40; i++) {
      const [H, B, dx] = [r.miedzy(2, 6), r.miedzy(3, 8), r.miedzy(-1, 1)];

      const rama = uklad({
        wezly: [w('A', 0, 0, r.z([UTWIERDZENIE, PRZEGUB])), w('B', dx, H), w('C', B, H * r.miedzy(0.7, 1.3)), w('D', B, 0, UTWIERDZENIE)], typy: [{ EI: r.miedzy(1e3, 5e4), EA: r.miedzy(1e5, 2e6) }],
        prety: [p('1', 'A', 'B', r.z([{}, { koniecDo: HAK }])), p('2', 'B', 'C', r.z([{}, { koniecDo: HAK }])), p('3', 'C', 'D')],
      });

      const d = policz(rama, masa);

      for (const { omega, q } of d.postacie) {
        const wolne = d.metoda.wolne.map((nr) => wymagane(q[nr], 'amplituda'));
        const [Kq, Mq] = [d.K, d.M].map((A) => A.map((wiersz) => iloczynSkalarny(wiersz, wolne)));
        expect(iloczynSkalarny(wymagane(Mq, 'Mq'), wolne) / energiaRuchu(d, q)).toBeCloseTo(1, 8);

        const reszty = wymagane(Kq, 'Kq').map((v, nr) => v - omega ** 2 * wymagane(Mq?.[nr], 'wyraz Mq'));
        const skala = Math.max(...d.K.map((wiersz) => iloczynSkalarny(wiersz.map(Math.abs), wolne.map(Math.abs))));
        expect(Math.max(...reszty.map(Math.abs)) / skala).toBeLessThan(1e-8);
      }
    }
  });

  it.each([2, 6, 9])('trzy pierwsze postacie dużej siatki są te same, co z pełnego rozwiązania, rama %i', (ziarno) => {
    const siatka = podzielPrety(ramaZZajec(ziarno), 6);
    const [trzy, wszystkie] = [policz(siatka, () => 100, 3), policz(siatka, () => 100)];

    expect(wszystkie.postacie.length).toBeGreaterThan(40);
    expect(trzy.postacie).toHaveLength(3);

    for (const [nr, { omega, q }] of trzy.postacie.entries()) {
      const pelna = wymagane(wszystkie.postacie[nr], 'postać z pełnego rozwiązania');

      expect(omega / pelna.omega).toBeCloseTo(1, 9);
      expect(Math.max(...q.map((v, i) => Math.abs(Math.abs(v) - Math.abs(wymagane(pelna.q[i], 'amplituda')))))).toBeLessThan(1e-4);
    }
  });

  it('gęstszy podział nigdy nie podnosi częstości', () => {
    const r = losowe(82);

    for (let i = 0; i < 10; i++) {
      const rama = uklad({ wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 0, r.miedzy(2, 5)), w('C', r.miedzy(3, 7), 4), w('D', 8, 0, PRZEGUB)], typy: [{ EI: 1e4, EA: 1e6 }], prety: [p('1', 'A', 'B'), p('2', 'B', 'C'), p('3', 'C', 'D')] });
      const [rzadko, gesto] = [policz(rama, () => 40), policz(podzielPrety(rama, 4), () => 40)];

      for (let k = 0; k < 3; k++) expect(omegaPostaci(gesto, k)).toBeLessThanOrEqual(omegaPostaci(rzadko, k) * (1 + 1e-9));

      expect(gesto.masaT).toBeCloseTo(rzadko.masaT, 9);
    }
  });
});

it('nazwa części prowadzi do pręta z zadania', () => {
  expect(podzielPrety(wspornik, 2).prety.map((q) => pretCalosci(q.id))).toEqual(['AB', 'AB']);
});
