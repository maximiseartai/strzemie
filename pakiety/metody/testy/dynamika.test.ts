import { describe, expect, it } from 'vitest';
import type { Uklad } from '@strzemie/uklady';
import { losowe } from '../../silnik/testy/pomoc.ts';
import { p, PRZEGUB, uklad, UTWIERDZENIE, w, WALEK } from '../../uklady/testy/pomoc.ts';
import {
  amplitudyPostaci,
  drgania,
  najgorszePrzekroje,
  naRadianyNaSekunde,
  odpowiedz,
  ortogonalnosc,
  silyDynamiczne,
  wJednostce,
  WSPOLCZYNNIKI_DRGAN,
  type Drgania,
  type Masa,
  type Punkt,
  type ProfilePretow,
} from '../src/index.ts';

function policz(u: Uklad, masy: Masa[], punktSily: Punkt | null = null): Drgania {
  const wynik = drgania(u, masy, punktSily);

  if (!wynik.ok) throw new Error(wynik.powod);

  return wynik.drgania;
}

const profil = (nazwa: string, A: number, W: number) => ({ nazwa, rodzina: null, h: 180, A, I: 1450, W });

describe('siła obok masy', () => {
  const EI = 5000;
  const L = 4;
  const masaTon = 0.3;
  const wspornik = uklad({ typy: [{ EI }], wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', L, 0)], prety: [p('AB', 'A', 'B')] });

  it.each([0.5, 0.9, 1.3, 3])('wspornik z masą na końcu i siłą w połowie: A = δ₁P·P/(1 − δ₁₁·m·p²), p/ω = %f', (stosunek) => {
    const d = policz(wspornik, [{ punkt: { wezel: 'B' }, m: 1000 * masaTon }], { pret: 'AB', x: L / 2 });
    const [delta11, delta1P] = [L ** 3 / (3 * EI), (5 * L ** 3) / (48 * EI)];
    const omega = Math.sqrt(1 / (delta11 * masaTon));
    const pRadNaS = stosunek * omega;
    const o = odpowiedz(d, { masa: 'obok', kierunek: 'y', P: 8, p: pRadNaS });

    expect(d.stopnie).toHaveLength(1);
    expect(d.postacie[0]!.omega).toBeCloseTo(omega, 5);
    expect(o!.A[0]! / ((delta1P * 8) / (1 - delta11 * masaTon * pRadNaS ** 2))).toBeCloseTo(1, 6);
  });

  it('w miejscu masy daje to samo co siła na masie, a dodatkowego stopnia swobody nie ma', () => {
    const r = losowe(31);

    for (let proba = 0; proba < 40; proba++) {
      const [h, l] = [r.miedzy(3, 5), r.miedzy(4, 8)];
      const rama = uklad({ wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 0, h), w('C', l, h, WALEK)], prety: [p('AB', 'A', 'B'), p('BC', 'B', 'C')] });
      const masy: Masa[] = [{ punkt: { pret: 'AB', x: r.miedzy(1, h - 1) }, m: r.miedzy(50, 500) }, { punkt: { pret: 'BC', x: r.miedzy(1, l - 1) }, m: r.miedzy(50, 500) }];
      const [bez, zPunktem] = [policz(rama, masy), policz(rama, masy, masy[1]!.punkt)];
      const p1 = r.miedzy(0.2, 3) * bez.postacie[0]!.omega;
      const wspolne = { kierunek: 'y', P: 3, p: p1 } as const;
      const [naMasie, obok] = [odpowiedz(bez, { masa: 1, ...wspolne })!, odpowiedz(zPunktem, { masa: 'obok', ...wspolne })!];

      expect(zPunktem.stopnie).toHaveLength(bez.stopnie.length);
      naMasie.A.forEach((A, i) => expect(obok.A[i]! / A).toBeCloseTo(1, 6));
    }
  });
});

it('jedna masa na ramie 1 × 1 m, 100 kg, EI = 5000: pierwsza amplituda równa 1, druga 0,4142 i −2,4142', () => {
  const rama = uklad({ typy: [{ EI: 5000 }], wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 1, 0), w('C', 1, 1)], prety: [p('AB', 'A', 'B'), p('BC', 'B', 'C')] });
  const d = policz(rama, [{ punkt: { wezel: 'C' }, m: 100 }]);
  const [pierwsza, druga] = d.postacie.map((q) => amplitudyPostaci(q, 'pierwsza'));

  expect(d.postacie.map((q) => q.omega)).toEqual([expect.closeTo(180.16, 1), expect.closeTo(629.38, 1)]);
  expect([pierwsza![0], druga![0]]).toEqual([1, 1]);
  expect([pierwsza![1]!, druga![1]!].map(Math.abs).toSorted((a, b) => a - b)).toEqual([expect.closeTo(Math.SQRT2 - 1, 4), expect.closeTo(Math.SQRT2 + 1, 4)]);
  expect(pierwsza![1]! * druga![1]!).toBeCloseTo(-1, 6);

  const [warunek] = ortogonalnosc(d, 'pierwsza');

  expect(warunek!.skladniki.map((s) => s.masaKg)).toEqual([100, 100]);
  expect(Math.abs(warunek!.sumaKg)).toBeLessThan(1e-6 * warunek!.sumaWartosciKg);
});

describe('naprężenia z ciężaru mas i z drgań', () => {
  const belka = uklad({ typy: [{ EI: 3045 }], wezly: [w('A', 0, 0, PRZEGUB), w('D', 3.5, 0, WALEK), w('E', 5.5, 0)], prety: [p('AD', 'A', 'D'), p('DE', 'D', 'E')] });
  const masy: Masa[] = [{ punkt: { pret: 'AD', x: 1 }, m: 100 }, { punkt: { pret: 'AD', x: 3 }, m: 150 }, { punkt: { wezel: 'E' }, m: 90 }];
  const profile: ProfilePretow = { E: 210, sigmaDop: 215, grupy: [{ profil: profil('I180', 27.9, 161), prety: [] }] };

  it('belka z siłą 800 N na końcu wspornika: M = 1,2·1,8 + 5·1,635 = 10,335 kNm, σ = 64,19 MPa', () => {
    const d = policz(belka, masy);
    const wymuszenie = { masa: 2, kierunek: 'y', P: 0.8, p: 10 } as const;
    const [przekroj] = najgorszePrzekroje(d, silyDynamiczne(d, wymuszenie, odpowiedz(d, wymuszenie)!), profile);

    expect(Math.abs(przekroj!.statyczneM)).toBeCloseTo(0.9 * 2, 6);
    expect(Math.abs(przekroj!.dynamiczneM)).toBeCloseTo(1.635, 2);
    expect(Math.abs(przekroj!.M)).toBeCloseTo(10.335, 1);
    expect(przekroj!.sigma).toBeCloseTo(64.19, 0);
  });

  it('bez profilu zostaje sam moment obliczeniowy', () => {
    const d = policz(belka, masy);
    const [przekroj] = najgorszePrzekroje(d, [0, 0, 1], null);

    expect(Math.abs(przekroj!.M)).toBeCloseTo(WSPOLCZYNNIKI_DRGAN.statyczny * 1.8 + WSPOLCZYNNIKI_DRGAN.dynamiczny * 2, 5);
  });

  it('masa dzieli pręt, a obie części zostają przy profilu tego pręta', () => {
    const r = losowe(5);

    for (let proba = 0; proba < 30; proba++) {
      const [h, l] = [r.miedzy(3, 5), r.miedzy(4, 8)];
      const rama = uklad({ wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 0, h), w('C', l, h, PRZEGUB)], prety: [p('AB', 'A', 'B'), p('BC', 'B', 'C')] });
      const d = policz(rama, [{ punkt: { pret: 'BC', x: r.miedzy(1, l - 1) }, m: 300 }, { punkt: { pret: 'AB', x: r.miedzy(1, h - 1) }, m: 200 }], { pret: 'BC', x: l / 2 });
      const dwaProfile: ProfilePretow = { E: 205, sigmaDop: 200, grupy: [{ profil: profil('słup', 20, 100), prety: [] }, { profil: profil('rygiel', 40, 300), prety: ['BC'] }] };
      const przekroje = najgorszePrzekroje(d, d.stopnie.map(() => 2), dwaProfile);

      expect(d.zPreta.toSorted()).toEqual(['AB', 'AB', ...Array.from({ length: d.zPreta.length - 2 }, () => 'BC')]);
      expect(przekroje).toHaveLength(2);

      for (const { grupa, pret, M, N, sigma } of przekroje) {
        const { A, W } = dwaProfile.grupy[grupa]!.profil;

        expect(d.zPreta[pret]).toBe(grupa === 0 ? 'AB' : 'BC');
        expect(sigma).toBeCloseTo(10 * (Math.abs(N) / A + (100 * Math.abs(M)) / W), 6);
      }
    }
  });
});

it('ta sama częstość w obrotach, hercach i radianach', () => {
  expect(naRadianyNaSekunde({ wartosc: 3000, jednostka: 'obr/min' })).toBeCloseTo(100 * Math.PI, 9);
  expect(naRadianyNaSekunde({ wartosc: 50, jednostka: 'Hz' })).toBeCloseTo(100 * Math.PI, 9);
  expect(wJednostce(100 * Math.PI, 'Hz').wartosc).toBeCloseTo(50, 9);
  expect(naRadianyNaSekunde(wJednostce(12.5, 'rad/s'))).toBe(12.5);
});

it('postacie losowych ram są prostopadłe względem mas w każdej skali, a pierwsza niezerowa amplituda jest równa 1', () => {
  const r = losowe(14);

  for (let proba = 0; proba < 60; proba++) {
    const [h, l] = [r.miedzy(3, 5), r.miedzy(4, 8)];
    const rama = uklad({ wezly: [w('A', 0, 0, r.z([UTWIERDZENIE, PRZEGUB])), w('B', 0, h), w('C', l, h), w('D', l, 0, UTWIERDZENIE)], prety: [p('AB', 'A', 'B'), p('BC', 'B', 'C'), p('CD', 'C', 'D')] });
    const d = policz(rama, Array.from({ length: r.z([2, 3, 6]) }, (_, i): Masa => ({ punkt: { pret: ['AB', 'BC', 'CD'][i % 3]!, x: r.miedzy(0.2, 2.8) }, m: r.miedzy(50, 900) })));

    for (const postac of d.postacie) expect(amplitudyPostaci(postac, 'pierwsza').find((a) => a !== 0)).toBe(1);

    for (const { sumaKg, sumaWartosciKg } of ortogonalnosc(d, r.z(['pierwsza', 'najwieksza']))) expect(Math.abs(sumaKg)).toBeLessThanOrEqual(1e-5 * sumaWartosciKg);
  }
});
