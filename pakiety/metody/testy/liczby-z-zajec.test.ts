import { describe, expect, it } from 'vitest';
import { RUCHY, stanTeraz, zlozStany, type Policzony, type Uklad, type WiezUkladu } from '@strzemie/uklady';
import { p, policz, PRZEGUB, trzyma, uklad, UTWIERDZENIE, w, WALEK } from '../../uklady/testy/pomoc.ts';
import {
  mechanizmy, metodaPrzemieszczen, metodaSil, nalozenie, nosnoscStatyczna, przygotujNosnosc, rownania, rownaniaPrzemieszczen, stalaNosnosc, wPunkcie, wspolczynnik, wyrazWolny, type MetodaSil,
} from '../src/index.ts';

const HAK = { obrot: 'wolny' } as const;

const OSIOWY = { praca: 'osiowa' } as const;

const ALFA_T = 1.2e-5;

const reakcja = (wezel: string, ruch: 'x' | 'y'): WiezUkladu => ({ co: 'podpora', wezel, ruch });

function rozwiazanie(u: Uklad, zdjete: WiezUkladu[]) {
  const m: MetodaSil = metodaSil(u, zdjete)!;
  const r = rownania(m, ['sily']);

  return {
    X: r.X, delta: (i: number, k: number) => wspolczynnik(m, i, k) * m.EI, wolny: (i: number) => wyrazWolny(m, i, ['sily']) * m.EI, po: nalozenie(m, ['sily'], r.X), nr: (id: string) => m.podstawowy.model.numerPreta.get(id)!,
  };
}

const ruchWezla = (wynik: Policzony, wezel: string, ruch: 'x' | 'y' | 'wokolZ'): number => stanTeraz(wynik).ruch[6 * wynik.model.numerWezla.get(wezel)! + RUCHY.indexOf(ruch)]!;

interface PretDoWezla {
  dx: number;
  dol: number;
  przegub: boolean;
  bezOsi?: boolean;
  q?: number;
}

type Trojka = [number, number, number];

const wyznacznik = (A: number[][]): number => A[0]![0]! * (A[1]![1]! * A[2]![2]! - A[1]![2]! * A[2]![1]!) - A[0]![1]! * (A[1]![0]! * A[2]![2]! - A[1]![2]! * A[2]![0]!) + A[0]![2]! * (A[1]![0]! * A[2]![1]! - A[1]![1]! * A[2]![0]!);

function jedenWezel(prety: readonly PretDoWezla[], P: Trojka, EI: number, EA: number): Trojka {
  const K = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  const prawa: Trojka = [...P];

  for (const { dx, dol, przegub, bezOsi = false, q = 0 } of prety) {
    const L = Math.hypot(dx, dol);
    const [wzdluz, wPoprzek] = [[dx / L, dol / L, 0], [-dol / L, dx / L, 0]];
    const [a, b, c] = przegub ? [3, 3, 3] : [12, 6, 4];

    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) {
        const obrot = [Number(i === 2), Number(j === 2)] as const;

        K[i]![j]! += (bezOsi ? 0 : (EA / L) * wzdluz[i]! * wzdluz[j]!) + (a / L ** 3) * EI * wPoprzek[i]! * wPoprzek[j]!
          + (b / L ** 2) * EI * (wPoprzek[i]! * obrot[1] + obrot[0] * wPoprzek[j]!) + (c / L) * EI * obrot[0] * obrot[1];
      }
    }

    prawa[1] += (5 * q * L) / 8;
    prawa[2] += (q * L ** 2) / 8;
  }

  const kolumna = (k: number) => K.map((wiersz, i) => wiersz.map((v, j) => (j === k ? prawa[i]! : v)));

  return [0, 1, 2].map((k) => wyznacznik(kolumna(k)) / wyznacznik(K)) as Trojka;
}

const ZRODLO = 'https://przemyslaw.litewka.pracownik.put.poznan.pl/zadania.html';

describe(`zadania z kolokwiów i podręcznika, ${ZRODLO}: każda liczba ma źródło i wzór policzony obok`, () => {
  it('słup 4 m, rygiel 3 + 1 m z podporą w 3 m, 6 kN/m na słupie, 30 kN na końcu', () => {
    const { X, delta, wolny } = rozwiazanie(uklad({
      wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 0, 4), w('C', 3, 4, WALEK), w('D', 4, 4)],
      prety: [p('AB', 'A', 'B'), p('BC', 'B', 'C'), p('CD', 'C', 'D')],
      obciazenia: [{ rodzaj: 'liniowe', prety: ['AB'], x1: 0, x2: 4, q1: 6, q2: 6, pochylenie: 90 }, { rodzaj: 'silaWezla', wezel: 'D', P: 30 }],
    }), [reakcja('C', 'y')]);

    const [slup, rygiel, wiatr] = [120 * 4 * 3, (30 * 3 ** 2) / 2 + (30 * 3 ** 3) / 3, ((6 * 4 ** 3) / 6) * 3];

    expect(delta(0, 0)).toBeCloseTo(45, 3);
    expect(delta(0, 0)).toBeCloseTo(4 * 3 ** 2 + 3 ** 3 / 3, 3);
    expect(wolny(0)).toBeCloseTo(-2037, 1);
    expect(wolny(0)).toBeCloseTo(-(slup + rygiel + wiatr), 1);
    expect(X[0]).toBeCloseTo(2037 / 45, 3);
  });

  it('rama 4 × 6 m przecięta w przegubie w środku rygla, 8 kN/m na połowie: połowa symetryczna i połowa antysymetryczna', () => {
    const { X, po, nr } = rozwiazanie(uklad({
      wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 0, 4), w('C', 3, 4), w('D', 6, 4), w('E', 6, 0, UTWIERDZENIE)],
      prety: [p('AB', 'A', 'B'), p('BC', 'B', 'C', { koniecDo: HAK }), p('CD', 'C', 'D'), p('ED', 'E', 'D')],
      obciazenia: [{ rodzaj: 'liniowe', prety: ['CD'], x1: 0, x2: 3, q1: 8, q2: 8 }],
    }), [{ co: 'koniec', pret: 'BC', koniec: 'do', ruch: 'wzdluz' }, { co: 'koniec', pret: 'BC', koniec: 'do', ruch: 'pion' }]);

    const rozpor = (36 * 4 ** 2) / 2 / ((2 * 4 ** 3) / 3);
    const pionowa = ((8 * 3 ** 4) / 8 + 36 * 3 * 4) / (2 * (3 ** 3 / 3 + 3 ** 2 * 4));

    expect(X.map(Math.abs)).toEqual([expect.closeTo(6.75, 4), expect.closeTo(5.7, 4)]);
    expect([rozpor, pionowa]).toEqual([6.75, 5.7]);

    const naKoncach = (id: string) => [0, 4].map((x) => Math.abs(wPunkcie(po, nr(id), 'M', x)));

    expect(naKoncach('AB')).toEqual([expect.closeTo(9.9, 3), expect.closeTo(17.1, 3)]);
    expect(naKoncach('ED')).toEqual([expect.closeTo(8.1, 3), expect.closeTo(18.9, 3)]);
  });

  it('ukośny słup (3, 4), rygiel 3 + 1 m na sprężynie EI/6, 4 kN/m', () => {
    const { X, delta, wolny } = rozwiazanie(uklad({
      typy: [{ EI: 6000 }],
      wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 3, 4), w('C', 6, 4, trzyma({ y: 1000 })), w('D', 7, 4)],
      prety: [p('AB', 'A', 'B'), p('BC', 'B', 'C'), p('CD', 'C', 'D')],
      obciazenia: [{ rodzaj: 'liniowe', prety: ['BC', 'CD'], x1: 0, x2: 4, q1: 4, q2: 4 }],
    }), [reakcja('C', 'y')]);

    const slup = (5 / 6) * (2 * 32 * 3 + 2 * 80 * 6 + 32 * 6 + 80 * 3);
    const rygiel = 2 * (3 ** 4 / 4 + (2 * 3 ** 3) / 3 + 3 ** 2 / 2);

    expect(delta(0, 0)).toBeCloseTo(120, 3);
    expect(delta(0, 0)).toBeCloseTo(3 ** 3 / 3 + (5 / 3) * (3 ** 2 + 3 * 6 + 6 ** 2) + 6, 3);
    expect(wolny(0)).toBeCloseTo(-1405.5, 2);
    expect(wolny(0)).toBeCloseTo(-(slup + rygiel), 2);
    expect(X[0]).toBeCloseTo(11.7125, 4);
  });

  it('ukośny słup (3, 4), rygiel 6 m z przegubami, słup 4 m, 8 kN/m w rzucie, 16 kN: jeden przesuw', () => {
    const wynik = metodaPrzemieszczen(uklad({
      wezly: [w('0', 0, 0, UTWIERDZENIE), w('1', 3, 4), w('2', 9, 4), w('3', 9, 0, UTWIERDZENIE)],
      prety: [p('01', '0', '1', { koniecDo: HAK }), p('12', '1', '2', { koniecOd: HAK, koniecDo: HAK }), p('32', '3', '2', { koniecDo: HAK })],
      obciazenia: [
        { rodzaj: 'liniowe', prety: ['01'], x1: 0, x2: 5, q1: 8, q2: 8, naRzut: true }, { rodzaj: 'liniowe', prety: ['12'], x1: 0, x2: 6, q1: 8, q2: 8 }, { rodzaj: 'silaWezla', wezel: '1', P: 16 },
      ],
    }));

    if (!wynik.ok) throw new Error(wynik.powod);

    const { metoda: m } = wynik;
    const r = rownaniaPrzemieszczen(m, ['sily']);
    const [naUkos, wPionie] = [(3 / 5 ** 3) * (5 / 4) ** 2, 3 / 4 ** 3];
    const praca = ((3 / 8) * 8 * 3 + 16 + (8 * 6) / 2) * (3 / 4);

    expect(m.r[0]![0]! / m.EI).toBeCloseTo(0.084375, 6);
    expect(naUkos + wPionie).toBeCloseTo(0.084375, 12);
    expect(Math.abs(r.wolne[0]!)).toBeCloseTo(36.75, 4);
    expect(praca).toBeCloseTo(36.75, 12);
    expect(Math.abs(r.z[0]! * m.EI)).toBeCloseTo(435.56, 1);
  });

  it('słup 3 m i rygiel 6 m między przegubami, ogrzane o 20 °C, EI = 8000', () => {
    const wynik = policz(uklad({
      typy: [{ EI: 8000, h: 200 }],
      wezly: [w('0', 0, 0, PRZEGUB), w('1', 0, 3), w('2', 6, 3, PRZEGUB)], prety: [p('01', '0', '1'), p('12', '1', '2')],
      obciazenia: [{ rodzaj: 'temperatura', prety: ['01', '12'], roznica: 0, rownomierna: 20 }],
    }));

    const [katSlupa, katRygla] = [(-ALFA_T * 20 * 6) / 3, (ALFA_T * 20 * 3) / 6];
    const obrot = (8000 * katSlupa + 4000 * katRygla) / 12_000;
    const M = 8000 * (obrot - katSlupa);
    const r = { wynik, mnozniki: [1], stan: stanTeraz(wynik) };

    expect(M).toBeCloseTo(1.6, 12);
    expect(Math.abs(wPunkcie(r, 0, 'M', 3))).toBeCloseTo(1.6, 5);
    expect([0, 1].map((nr) => wPunkcie(r, nr, 'N', 1))).toEqual([expect.closeTo(-M / 6, 5), expect.closeTo(-M / 3, 5)]);
  });

  it('kratownica 4 × 3 m na dwóch sprężynach EA/2, przekątna ogrzana o 10 °C: górny węzeł idzie o 9,901·α_t', () => {
    const EA = 100_000;

    const wynik = policz(uklad({
      typy: [{ EA }],
      wezly: [w('1', 0, 0, PRZEGUB), w('2', 4, 0, trzyma({ y: EA / 2 })), w('3', 4, 3, trzyma({ x: EA / 2 })), w('4', 0, 3)],
      prety: [p('12', '1', '2', OSIOWY), p('23', '2', '3', OSIOWY), p('43', '4', '3', OSIOWY), p('14', '1', '4', OSIOWY), p('13', '1', '3', OSIOWY)],
      obciazenia: [{ rodzaj: 'temperatura', prety: ['13'], roznica: 0, rownomierna: 10 }],
    }));

    const silaPrzekatnej = (10 * 5) / (5 + 2 * 0.8 ** 2 + 2 * 0.6 ** 2 + 3 * 0.6 ** 2);

    expect(2 * 0.8 * silaPrzekatnej).toBeCloseTo(9.901, 3);
    expect(ruchWezla(wynik, '4', 'x') / ALFA_T).toBeCloseTo(9.901, 3);
  });

  it('dwa ukośne pręty i rygiel z przegubem w jednym węźle, 10 kN i 5 kN/m: dziesięć cyfr z podręcznika', () => {
    const [EI, EA] = [350.55, 217_300];

    const wynik = policz(uklad({
      typy: [{ EI, EA }],
      wezly: [w('1', 0, 0, UTWIERDZENIE), w('2', 3, 4), w('3', 3, 0, UTWIERDZENIE), w('4', 6, 4, PRZEGUB)],
      prety: [p('I', '1', '2'), p('II', '2', '3'), p('III', '2', '4', { koniecDo: HAK })],
      obciazenia: [{ rodzaj: 'silaWezla', wezel: '2', P: 10, pochylenie: 90 }, { rodzaj: 'liniowe', prety: ['III'], x1: 0, x2: 3, q1: 5, q2: 5 }],
    }));

    const obok = jedenWezel([{ dx: -3, dol: 4, przegub: false }, { dx: 0, dol: 4, przegub: false }, { dx: 3, dol: 0, przegub: true, q: 5 }], [10, 0, 0], EI, EA);
    const silnik = [ruchWezla(wynik, '2', 'x'), -ruchWezla(wynik, '2', 'y'), -ruchWezla(wynik, '2', 'wokolZ')];

    [0.0001619738, 0.0001504971, 0.0057534136].forEach((zrodlo, i) => {
      expect(silnik[i]).toBeCloseTo(zrodlo, 9);
      expect(obok[i]).toBeCloseTo(zrodlo, 9);
    });

    const nadSlupem = Math.abs(wPunkcie({ wynik, mnozniki: [1], stan: zlozStany(wynik.stany, [1]) }, 2, 'M', 0));

    expect(nadSlupem).toBeCloseTo(3.590555265, 6);
  });

  it('belka 5 + 4 m, 3q w 3 m i q na drugim przęśle: dwa mechanizmy z równania pracy', () => {
    const z = przygotujNosnosc(uklad({
      wezly: [w('A', 0, 0, PRZEGUB), w('B', 5, 0, WALEK), w('C', 9, 0, WALEK)], prety: [p('AB', 'A', 'B'), p('BC', 'B', 'C')],
      obciazenia: [{ rodzaj: 'sila', prety: ['AB'], x: 3, P: 3 }, { rodzaj: 'liniowe', prety: ['BC'], x1: 0, x2: 4, q1: 1, q2: 1 }],
    }), [stalaNosnosc(1), stalaNosnosc(1)]);

    if (!z.ok) throw new Error('Zadanie się nie policzyło.');

    const [podSila, drugiePrzeslo] = [(1 + 3 / 5) / ((3 * 3 * 2) / 5), (6 + 4 * Math.SQRT2) / 4 ** 2];

    expect([podSila, drugiePrzeslo]).toEqual([expect.closeTo(0.4444, 4), expect.closeTo(0.7286, 4)]);
    expect(nosnoscStatyczna(z.zadanie)!.mnoznik).toBeCloseTo(podSila, 6);
    expect(mechanizmy(z.zadanie).some((m) => Math.abs((m.mnoznik ?? 0) - drugiePrzeslo) < 1e-3)).toBe(true);
  });
});
