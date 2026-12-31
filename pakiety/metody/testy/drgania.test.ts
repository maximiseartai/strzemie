/** Drgania z masami skupionymi: rama i belka z zajęć krok po kroku, wzór zamknięty i własności, które musi mieć każdy taki układ. */
import { describe, expect, it } from 'vitest';
import type { Uklad } from '@strzemie/uklady';
import { losowe } from '../../silnik/testy/pomoc.ts';
import { p, PRZEGUB, uklad, UTWIERDZENIE, w, WALEK } from '../../uklady/testy/pomoc.ts';
import { drgania, ocenRezonans, odpowiedz, silyDynamiczne, stanSil, udzialy, wPunkcie, naRadianyNaSekunde, type Drgania, type Masa } from '../src/index.ts';

const POZNAN = 'https://przemyslaw.litewka.pracownik.put.poznan.pl';
const jakWZrodle = (nasza: number, zrodlo: number, wzgledem = 2e-3) => expect(Math.abs(nasza - zrodlo), `${nasza} zamiast ${zrodlo}`).toBeLessThanOrEqual(wzgledem * Math.abs(zrodlo));
function policz(u: Uklad, masy: Masa[]): Drgania {
  const d = drgania(u, masy);
  if (!d.ok) throw new Error(d.powod);
  return d.drgania;
}
/** Postać z książki ma dowolną skalę i znak, więc porównuje się proporcje. */
const proporcje = (A: readonly number[], zrodlo: readonly number[], wzgledem = 6e-3) => { const k = zrodlo.reduce((n, v, i) => (Math.abs(v) > Math.abs(zrodlo[n]!) ? i : n), 0); zrodlo.forEach((v, i) => expect(Math.abs(A[i]! / A[k]! - v / zrodlo[k]!), `${i}: ${A.join()}`).toBeLessThan(wzgledem)); };

describe(`zadanie 11: słup 4 m z wysięgiem 1 m, 300 kg w połowie słupa i 100 kg na wysięgu, EI = 6000 kNm², ${POZNAN}/dynamika2.pdf`, () => {
  const EI = 6000;
  const d = policz(uklad({ wezly: [w('0', 0, 0, UTWIERDZENIE), w('1', 0, 4), w('2', 1, 4)], typy: [{ EI }], prety: [p('01', '0', '1'), p('12', '1', '2')] }), [{ punkt: { wezel: '2' }, m: 100 }, { punkt: { pret: '01', x: 2 }, m: 300 }]);
  // Współrzędne w kolejności ze źródła: masa na słupie w bok, masa na wysięgu w pionie i w bok. Źródło ma je w lewo i w górę.
  const [q1, q2, q3] = [[1, 'x'], [0, 'y'], [0, 'x']].map(([masa, kierunek]) => d.stopnie.findIndex((s) => s.masa === masa && s.kierunek === kierunek)) as [number, number, number];
  const D = (i: number, k: number) => d.delta[i]![k]!.razem * EI;

  it('trzy stopnie swobody: masa na słupie nie rusza się w pionie, bo słup jest nieściśliwy', () => expect(d.stopnie).toHaveLength(3));
  it('podatności z wykresów jednostkowych', () => {
    expect([D(q1, q1), D(q1, q2), D(q1, q3), D(q2, q2), D(q2, q3), D(q3, q3)]).toEqual([8 / 3, 2, 20 / 3, 13 / 3, 8, 64 / 3].map((v) => expect.closeTo(v, 4)));
  });
  it('wartości własne, częstości i postacie', () => {
    [0.03243, 0.4218, 2.164].forEach((l, i) => jakWZrodle(d.postacie[i]!.lambda, l, 5e-4));
    [44.1, 159.1, 360.3].forEach((o, i) => jakWZrodle(d.postacie[i]!.omega, o, 5e-4));
    const A = (i: number) => [d.postacie[i]!.A[q1]!, d.postacie[i]!.A[q2]!, d.postacie[i]!.A[q3]!];
    proporcje(A(0), [0.27, 0.312, 0.831]);
    proporcje(A(1), [0.501, -0.865, -0.164]);
    proporcje(A(2), [-0.571, -1.182, 1]);
  });
  it('dwie siły przy 5000 obr/min: amplitudy, siły dynamiczne i moment w utwierdzeniu', () => {
    const pw = naRadianyNaSekunde({ wartosc: 5000, jednostka: 'obr/min' });
    jakWZrodle(pw, 523.6, 1e-4);
    // W źródle P₁ = 5 kN w dół na wysięgu i P₂ = 10 kN w lewo na słupie.
    const [a, b] = [{ masa: 0, kierunek: 'y', P: 5, p: pw }, { masa: 1, kierunek: 'x', P: -10, p: pw }] as const;
    const [oa, ob] = [odpowiedz(d, a)!, odpowiedz(d, b)!];
    const A = oa.A.map((v, i) => v + ob.A[i]!);
    // Źródło rozwiązuje układ z czterema cyframi, a wyznacznik jest różnicą dużych liczb, więc zostaje mu 0,3% błędu.
    jakWZrodle(-A[q1]!, -0.0001323, 5e-3);
    jakWZrodle(-A[q2]!, 0.0002036, 5e-3);
    // Najmniejsza amplituda jest różnicą prawie równych liczb. Z macierzy zaokrąglonej do czterech cyfr wychodzi 2,151·10⁻⁶, a dokładnie 1,521·10⁻⁶.
    jakWZrodle(-A[q3]!, 0.00000152089, 1e-3);
    const F = silyDynamiczne(d, a, oa).map((v, i) => v + silyDynamiczne(d, b, ob)[i]!);
    // Różnica dwóch prawie równych liczb, więc źródło ma tu tylko dwie cyfry.
    jakWZrodle(-F[q1]!, -0.881, 5e-2);
    jakWZrodle(-F[q2]!, 0.581, 3e-2);
    jakWZrodle(-F[q3]!, 0.0417, 5e-3);
    // Masa podzieliła słup na dwa pręty, a pierwszy z nich zaczyna się w utwierdzeniu.
    const M = (x: number, sily: readonly number[], ciezar = 0) => wPunkcie(stanSil(d, sily, ciezar), 0, 'M', x);
    jakWZrodle(Math.abs(M(0, F)), 0.93, 6e-2);
    // 0,598 · 1 + 0,0417 · 2 = 0,681. Źródło ma 0,71, bo bierze amplitudę z zaokrąglonej macierzy.
    jakWZrodle(Math.abs(M(2, F)), 0.681, 1e-3);
    // Ciężar 1 kN na wysięgu 1 m.
    expect(Math.abs(M(0, [], 1))).toBeCloseTo(1, 6);
    expect(ocenRezonans(d, pw).najblizsza.polozenie).toBe('poza strefą');
  });
});

describe(`zadanie 12: belka 5 m ze wspornikiem 2 m, 200, 220 i 180 kg, EI = 672,4 kNm², ${POZNAN}/projekty/proj104.pdf`, () => {
  const EI = 672.4;
  const d = policz(uklad({ wezly: [w('A', 0, 0, PRZEGUB), w('B', 5, 0, WALEK), w('C', 7, 0)], typy: [{ EI }], prety: [p('AB', 'A', 'B'), p('BC', 'B', 'C')] }), [{ punkt: { pret: 'AB', x: 2 }, m: 200 }, { punkt: { pret: 'AB', x: 4 }, m: 220 }, { punkt: { wezel: 'C' }, m: 180 }]);
  it('podatności: dwie masy na jednym pręcie dzielą go po kolei', () => {
    expect(d.stopnie.map((s) => s.kierunek)).toEqual(['y', 'y', 'y']);
    [[2.4, 1.3333, -2.8], [1.3333, 1.0667, -2.4], [-2.8, -2.4, 9.3333]].forEach((q, i) => q.forEach((v, k) => jakWZrodle(d.delta[i]![k]!.razem * EI, v, 1e-4)));
  });
  it('λ jak w źródle, a ω₂ i ω₃ poprawnie zamienione: 46,53 i 133,37, nie 44,36 i 140,59', () => {
    [0.09774, 0.64386, 5.29097].forEach((l, i) => jakWZrodle(d.postacie[i]!.lambda, l, 2e-4));
    [18.13, 46.53, 133.37].forEach((o, i) => jakWZrodle(d.postacie[i]!.omega, o, 3e-4));
    // Pomyłka źródła jest poza jego zaokrągleniami.
    expect(Math.abs(d.postacie[1]!.omega - 44.36) / 44.36).toBeGreaterThan(0.04);
    expect(Math.abs(d.postacie[2]!.omega - 140.59) / 140.59).toBeGreaterThan(0.04);
  });
  it('postacie', () => {
    proporcje(d.postacie[0]!.A, [-0.371864, -0.290054, 0.986787], 1e-3);
    proporcje(d.postacie[1]!.A, [1, 0.371055, 0.552017], 1e-3);
    proporcje(d.postacie[2]!.A, [0.485675, -1, -0.155902], 1e-3);
  });
});

it('belka utwierdzona i podparta z masą w środku: ω = 10,47·√(EI/ml³)', () => {
  const d = policz(uklad({ wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 6, 0, WALEK)], typy: [{ EI: 5000 }], prety: [p('AB', 'A', 'B')] }), [{ punkt: { pret: 'AB', x: 3 }, m: 800 }]);
  expect(d.stopnie).toHaveLength(1);
  jakWZrodle(d.postacie[0]!.omega, Math.sqrt(768 / 7) * Math.sqrt(5000 / (0.8 * 216)), 1e-6);
});

it('dwie masy na nierozciągliwym ryglu idą w bok razem, więc to jeden stopień swobody z sumą mas', () => {
  const u = uklad({ wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 0, 4), w('C', 6, 4), w('D', 6, 0, UTWIERDZENIE)], prety: [p('AB', 'A', 'B'), p('BC', 'B', 'C'), p('CD', 'C', 'D')] });
  const d = policz(u, [{ punkt: { wezel: 'B' }, m: 500 }, { punkt: { wezel: 'C' }, m: 700 }]);
  expect(d.stopnie).toHaveLength(1);
  expect(d.M[0]![0]).toBeCloseTo(1.2, 5);
});

it('200 losowych układów z masami: równania ruchu, prostopadłość postaci, rozkład wychylenia i rezonans', () => {
  let sprawdzone = 0;
  let najwiecej = 0;
  for (let ziarno = 1; sprawdzone < 200; ziarno++) {
    const r = losowe(ziarno * 77);
    const [h, l] = [r.miedzy(3, 5), r.miedzy(4, 8)];
    const belka = r.los() < 0.5;
    const u = belka ? uklad({ wezly: [w('A', 0, 0, r.z([UTWIERDZENIE, PRZEGUB])), w('B', l, 0, WALEK), w('C', l + h, 0, ...(r.los() < 0.5 ? [WALEK] : []))], prety: [p('AB', 'A', 'B'), p('BC', 'B', 'C')] })
      : uklad({ wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', r.z([0, 1]), h), w('C', l, h), w('D', l, 0, r.z([UTWIERDZENIE, PRZEGUB]))], prety: [p('AB', 'A', 'B'), p('BC', 'B', 'C'), p('CD', 'C', 'D')] });
    const masy = Array.from({ length: r.z([1, 2, 3]) }, (): Masa => { const q = r.z(u.prety); return { punkt: { pret: q.id, x: r.miedzy(0.15, 0.85) * (q.id === 'BC' && belka ? h : q.id === 'AB' && belka ? l : 3) }, m: r.miedzy(50, 900) }; });
    const d = policz(u, masy);
    const n = d.stopnie.length;
    const delta = d.delta.map((q) => q.map((v) => v.razem));
    const opis = `ziarno ${ziarno}`;
    for (const [i, { omega, A }] of d.postacie.entries()) {
      const MA = d.M.map((q) => q.reduce((s, v, k) => s + v * A[k]!, 0));
      // Dwie masy blisko siebie mają bardzo wysoką częstość, a równanie jest wtedy różnicą dużych liczb.
      delta.forEach((q, a) => expect(Math.abs(A[a]! - omega ** 2 * q.reduce((s, v, k) => s + v * MA[k]!, 0)) / (1 + omega ** 2 * q.reduce((s, v, k) => s + Math.abs(v * MA[k]!), 0)), opis).toBeLessThan(1e-5));
      for (const inna of d.postacie.slice(i + 1)) expect(Math.abs(MA.reduce((s, v, k) => s + v * inna.A[k]!, 0)) / (d.m0 * n), opis).toBeLessThan(1e-6);
      if (i > 0) expect(omega).toBeGreaterThanOrEqual(d.postacie[i - 1]!.omega);
    }
    const wychylenie = delta.map((_, i) => r.miedzy(-1, 1) * (i + 1));
    const q = udzialy(d, wychylenie);
    wychylenie.forEach((v, i) => expect(q.reduce((s, c, k) => s + c * d.postacie[k]!.A[i]!, 0), opis).toBeCloseTo(v, 6));
    const s = d.stopnie[0]!;
    const sila = (pw: number) => odpowiedz(d, { masa: s.masa, kierunek: s.kierunek, P: 1, p: pw })!;
    const o1 = d.postacie[0]!.omega;
    // Powolna siła działa jak statyczna, a im bliżej częstości własnej, tym większa amplituda.
    expect(sila(o1 / 1000).wzmocnienie).toBeCloseTo(1, 4);
    if (Math.abs(d.postacie[0]!.A[0]!) > 0.05) expect(sila(0.98 * o1).wzmocnienie).toBeGreaterThan(sila(0.7 * o1).wzmocnienie);
    expect(ocenRezonans(d, 0.95 * o1).najblizsza.polozenie).toBe('w strefie');
    najwiecej = Math.max(najwiecej, n);
    sprawdzone++;
  }
  expect(najwiecej).toBeGreaterThan(3);
});
