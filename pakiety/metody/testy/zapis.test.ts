import { describe, expect, it } from 'vitest';
import { policzUklad } from '@strzemie/uklady';
import { losowyUklad } from '../../uklady/testy/losowy-uklad.ts';
import { HAK, p, policz, PRZEGUB, uklad, UTWIERDZENIE, w, WALEK } from '../../uklady/testy/pomoc.ts';
import {
  czteryCyfry, dobierzProfile, doCyfr, naprezeniaGrup, odPrzyczyn, profileRodziny, profilZTablic, stopienNiewyznaczalnosci, wedlugPrzyczyn, zProfilami,
  OZNACZENIA, type NaprezenieGrupy, type ProfilePretow, type RodzinaProfili, type Uczelnia,
} from '../src/index.ts';

const UCZELNIE = Object.keys(OZNACZENIA) as Uczelnia[];

describe('stopień niewyznaczalności', () => {
  it('każdy zapis daje tę samą liczbę, w belce z przegubem i w ramie zamkniętej też', () => {
    const belka = policz(uklad({ wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 4, 0, WALEK), w('C', 8, 0, WALEK)], prety: [p('1', 'A', 'B'), p('2', 'B', 'C')] }));
    expect(stopienNiewyznaczalnosci(belka, 'poznan')).toMatchObject({ symbol: 'SSN', wzor: '3u + 2n + p - g - 3', podstawienie: String.raw`3 \cdot 1 + 2 \cdot 0 + 2 - 0 - 3`, wynik: 2 });
    expect(stopienNiewyznaczalnosci(belka, 'poznanTarcze')).toMatchObject({ symbol: 'SSN', wzor: 'p - 3t', podstawienie: String.raw`5 - 3 \cdot 1`, wynik: 2 });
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

describe('profile', () => {
  it('pole i moment bezwładności z tablic', () => {
    // EN 10365, dla dwuteowników I dawna PN-91/H-93407, dla ceowników C dawna PN-86/H-93403.
    const tablice: [string, RodzinaProfili, number, number][] = [
      ['IPE 200', 'IPE', 28.5, 1943], ['IPE 300', 'IPE', 53.8, 8356], ['IPE 400', 'IPE', 84.5, 23130], ['IPE 600', 'IPE', 156, 92080], ['HEA 200', 'HEA', 53.8, 3692], ['HEA 300', 'HEA', 112.5, 18260], ['HEA 1000', 'HEA', 346.8, 553800],
      ['HEB 200', 'HEB', 78.1, 5696], ['HEB 300', 'HEB', 149.1, 25170], ['HEB 360', 'HEB', 180.6, 43190], ['HEB 450', 'HEB', 218, 79890], ['HEB 1000', 'HEB', 400, 644700], ['I 240', 'IPN', 46.1, 4250],
      ['UPE 200', 'UPE', 29, 1909], ['UPE 300', 'UPE', 56.6, 7823], ['C 200', 'UPN', 32.2, 1910],
    ];
    for (const [nazwa, rodzina, A, I] of tablice) {
      const q = profilZTablic(nazwa, rodzina);
      expect(Math.abs(q.A / A - 1), nazwa).toBeLessThan(3e-3);
      expect(Math.abs(q.I / I - 1), nazwa).toBeLessThan(3e-3);
    }
    expect(profileRodziny('HEB')).toHaveLength(24);
  });

  it('naprężenie w belce swobodnie podpartej: M/W', () => {
    const p300 = { E: 210, sigmaDop: 200, grupy: [{ profil: profilZTablic('IPE 300', 'IPE'), prety: [] }] };
    const r = policz(wedlugPrzyczyn(zProfilami(uklad({ wezly: [w('A', 0, 0, PRZEGUB), w('B', 6, 0, WALEK)], prety: [p('1', 'A', 'B')], obciazenia: [{ rodzaj: 'liniowe', prety: ['1'], x1: 0, x2: 6, q1: 20, q2: 20 }] }), p300)));
    expect(naprezeniaGrup(odPrzyczyn(r, ['sily']), p300)).toEqual([expect.objectContaining({ pret: 0, x: expect.closeTo(3, 6), M: expect.closeTo(90, 6), sigma: expect.closeTo((90 / p300.grupy[0]!.profil.W) * 1000, 6) })]);
  });

  /** Portal utwierdzony w obu słupach: im sztywniejszy rygiel, tym większe momenty u góry słupów. */
  const portal = uklad({
    wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 0, 4), w('C', 6, 4), w('D', 6, 0, UTWIERDZENIE)], prety: [p('AB', 'A', 'B'), p('BC', 'B', 'C'), p('CD', 'C', 'D')],
    obciazenia: [{ rodzaj: 'liniowe', prety: ['BC'], x1: 0, x2: 6, q1: 40, q2: 40 }, { rodzaj: 'silaWezla', wezel: 'B', P: 30, pochylenie: 90 }],
  });
  it('dwie grupy: stosunek sztywności zmienia siły, a każda ma swoje najgorsze miejsce', () => {
    const dwie: ProfilePretow = { E: 210, sigmaDop: 200, grupy: [{ profil: profilZTablic('HEB 160', 'HEB'), prety: ['AB', 'CD'] }, { profil: profilZTablic('IPE 360', 'IPE'), prety: ['BC'] }] };
    const zlozony = zProfilami(portal, dwie);
    expect(zlozony.prety.map((q) => q.przekroj)).toEqual(['1', '2', '1']);
    expect(zlozony.przekroje.map((q) => 'EI' in q && q.EI)).toEqual([expect.closeTo(2.1 * 2492, -2), expect.closeTo(2.1 * 16270, -2)]);
    const r = odPrzyczyn(policz(wedlugPrzyczyn(zlozony)), ['sily']);
    const [slupy, rygiel] = naprezeniaGrup(r, dwie) as [NaprezenieGrupy, NaprezenieGrupy];
    expect([slupy.pret, rygiel.pret]).toEqual([2, 1]);
    for (const q of [slupy, rygiel]) expect(q.sigma).toBeCloseTo(10 * (Math.abs(q.N) / dwie.grupy[q.grupa]!.profil.A + (100 * Math.abs(q.M)) / dwie.grupy[q.grupa]!.profil.W), 6);
  });
  it('dobór: każda grupa mieści się w naprężeniu, a z profilem o jeden mniejszym już nie', () => {
    const start: ProfilePretow = { E: 205, sigmaDop: 200, grupy: [{ profil: profilZTablic('HEA 100', 'HEA'), prety: ['AB', 'CD'] }, { profil: profilZTablic('IPE 80', 'IPE'), prety: ['BC'] }] };
    const dobrane = dobierzProfile(portal, start)!;
    const sigma = (q: ProfilePretow) => naprezeniaGrup(odPrzyczyn(policz(wedlugPrzyczyn(zProfilami(portal, q))), ['sily']), q).map((v) => v.sigma);
    expect(Math.max(...sigma(dobrane))).toBeLessThanOrEqual(200);
    dobrane.grupy.forEach((g, i) => {
      const rodzina = profileRodziny(g.profil.rodzina!);
      const mniejszy = rodzina[rodzina.findIndex((q) => q.nazwa === g.profil.nazwa) - 1]!;
      expect(Math.max(...sigma({ ...dobrane, grupy: dobrane.grupy.map((s, k) => (k === i ? { ...s, profil: mniejszy } : s)) }))).toBeGreaterThan(200);
    });
    expect(dobierzProfile(portal, { ...start, sigmaDop: 0.5 })).toBeNull();
  });
});

it('cztery cyfry znaczące jak na kartce', () => {
  expect([21.333333, 373.3333, 1080, 0.05969123, 7.67857, 4, -0.0000012, 12345.6, 0.5, 100].map(czteryCyfry)).toEqual(['21,33', '373,3', '1080', '0,05969', '7,679', '4', '\u22120,0000012', '12\u202f350', '0,5', '100']);
  expect(doCyfr(170.6667, 4)).toBe(170.7);
});
