import { describe, expect, it } from 'vitest';
import { policzUklad } from '@strzemie/uklady';
import { losowyUklad } from '../../uklady/testy/losowy-uklad.ts';
import { HAK, p, policz, PRZEGUB, uklad, UTWIERDZENIE, w, WALEK } from '../../uklady/testy/pomoc.ts';
import { czteryCyfry, doCyfr, naprezenie, odPrzyczyn, PROFILE, stopienNiewyznaczalnosci, wedlugPrzyczyn, zProfilem, type Uczelnia } from '../src/index.ts';

const UCZELNIE: Uczelnia[] = ['poznan', 'wroclaw', 'szczecin'];

describe('stopień niewyznaczalności', () => {
  it('trzy zapisy dają tę samą liczbę, w belce z przegubem i w ramie zamkniętej też', () => {
    const belka = policz(uklad({ wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 4, 0, WALEK), w('C', 8, 0, WALEK)], prety: [p('1', 'A', 'B'), p('2', 'B', 'C')] }));
    expect(stopienNiewyznaczalnosci(belka, 'poznan')).toMatchObject({ symbol: 'SSN', wzor: '3u + 2n + p - g - 3', podstawienie: String.raw`3 \cdot 1 + 2 \cdot 0 + 2 - 0 - 3`, wynik: 2 });
    expect(stopienNiewyznaczalnosci(belka, 'wroclaw')).toMatchObject({ symbol: 'n_h', podstawienie: String.raw`5 - 3 \cdot 1`, wynik: 2 });
    expect(stopienNiewyznaczalnosci(belka, 'szczecin')).toMatchObject({ symbol: 'n_s', podstawienie: '5 - 0 - 3', wynik: 2 });
    const zPrzegubem = policz(uklad({ wezly: [w('A', 0, 0, UTWIERDZENIE), w('G', 3, 0), w('B', 6, 0, UTWIERDZENIE)], prety: [p('1', 'A', 'G', { koniecDo: HAK }), p('2', 'G', 'B')] }));
    for (const u of UCZELNIE) expect(stopienNiewyznaczalnosci(zPrzegubem, u)!.wynik).toBe(2);
    const zamknieta = policz(uklad({ wezly: [w('A', 0, 0, PRZEGUB), w('B', 4, 0, WALEK), w('C', 4, 3), w('D', 0, 3)], prety: [p('1', 'A', 'B'), p('2', 'B', 'C'), p('3', 'C', 'D'), p('4', 'D', 'A')] }));
    for (const u of UCZELNIE) expect(stopienNiewyznaczalnosci(zamknieta, u)!.wynik).toBe(3);
  });
  it('na losowych układach wzór z rysunku zgadza się z silnikiem', () => {
    let policzone = 0;
    for (let z = 1; z <= 120; z++) {
      const wynik = policzUklad(losowyUklad(z, { przestrzen: false, kratownica: z % 3 === 0 }));
      if (!wynik.ok) continue;
      const s = UCZELNIE.map((u) => stopienNiewyznaczalnosci(wynik, u));
      if (s[0]) policzone++;
      for (const q of s) if (q) expect(q.wynik).toBe(wynik.wyznaczalnosc.stopien);
    }
    expect(policzone).toBeGreaterThan(60);
  });
});

it('profile mają pole i moment bezwładności z tablic', () => {
  const tablice: [string, number, number][] = [['IPE 200', 28.5, 1943], ['IPE 300', 53.8, 8356], ['IPE 400', 84.5, 23130], ['IPE 600', 156, 92080], ['HEA 200', 53.8, 3692], ['HEA 300', 112.5, 18260], ['HEB 200', 78.1, 5696], ['HEB 300', 149.1, 25170], ['IN 240', 46.1, 4250]];
  for (const [nazwa, A, I] of tablice) {
    const q = PROFILE.find((v) => v.nazwa === nazwa)!;
    expect(Math.abs(q.A / A - 1), nazwa).toBeLessThan(2e-3);
    expect(Math.abs(q.I / I - 1), nazwa).toBeLessThan(2e-3);
  }
  for (const rodzina of ['IPE', 'HEA', 'HEB', 'IN', 'RK']) {
    const W = PROFILE.filter((v) => v.rodzina === rodzina).map((v) => v.W);
    expect(W).toEqual(W.toSorted((a, b) => a - b));
  }
});

it('naprężenie w belce swobodnie podpartej: M/W', () => {
  const profil = PROFILE.find((v) => v.nazwa === 'IPE 300')!;
  const u = wedlugPrzyczyn(zProfilem(uklad({ wezly: [w('A', 0, 0, PRZEGUB), w('B', 6, 0, WALEK)], prety: [p('1', 'A', 'B')], obciazenia: [{ rodzaj: 'liniowe', prety: ['1'], x1: 0, x2: 6, q1: 20, q2: 20 }] }), profil));
  const r = policz(u);
  expect(naprezenie(odPrzyczyn(r, ['sily']), profil).sigma).toBeCloseTo((90 / profil.W) * 1000, 6);
});

it('cztery cyfry znaczące jak na kartce', () => {
  expect([21.333333, 373.3333, 1080, 0.05969123, 7.67857, 4, -0.0000012, 12345.6, 0.5, 100].map(czteryCyfry)).toEqual(['21,33', '373,3', '1080', '0,05969', '7,679', '4', '\u22120,0000012', '12\u202f350', '0,5', '100']);
  expect(doCyfr(170.6667, 4)).toBe(170.7);
});
