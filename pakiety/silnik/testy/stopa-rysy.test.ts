import { describe, expect, it } from 'vitest';

import { dobierzPretyStopy, dobierzStope, krokiStopy, policzStope, type DaneStopy, type SilyStopy, type WynikStopy } from '../src/stopa/index.ts';

import { losowe } from './pomoc.ts';
import { obliczeniowe, sily, stopa, zestaw, type Zadanie } from './stopa-pomoc.ts';

const [BOK, H, C, OTULINA, SREDNICA] = [2.4, 0.4, 0.3, 50, 16];

const [F_CTM, F_CM, E_CM, E_S] = [0.3 * Math.cbrt(25 ** 2), 33, 22_000 * (33 / 10) ** 0.3, 200_000];

const D = H * 1e3 - OTULINA - SREDNICA / 2;

const B = BOK * 1e3;

const M_CR = (F_CTM * B * (H * 1e3) ** 2) / 6 / 1e6;

const momentWLicu = (N: number, bok = BOK): number => ((N / bok) * ((bok - C) / 2) ** 2) / 2;

const dane = (zmiany: Partial<Zadanie> = {}, liczba = 10): DaneStopy => stopa({
  L: BOK, B: BOK, h: H, slup: { ksztalt: 'prostokat', L: C * 1e3, B: C * 1e3 }, zbrojenie: { otulina: OTULINA, L: { liczba, srednica: SREDNICA }, B: { liczba, srednica: SREDNICA } }, opcje: { przekroj: 'lico' }, zestawy: [zestaw(sily(1200))], ...zmiany,
});

const zPsi2 = (stale: SilyStopy, zmienne: SilyStopy, psi2: number): Zadanie['zestawy'] => {
  const z = zestaw(stale, zmienne);

  return z.sily.rodzaj === 'charakterystyczne' ? [{ ...z, sily: { ...z.sily, psi2 } }] : [z];
};

const rysy = (w: WynikStopy, kierunek: 'L' | 'B' = 'L') => {
  const [wynik, sprawdzenie] = [w.rysy[kierunek], w.sprawdzenia.find((s) => s.id === `rysyStopy-${kierunek}`)];

  if (!wynik || !sprawdzenie) throw new Error('Brakuje warunku rys.');

  return { ...wynik, sprawdzenie };
};

const zUdzialem = (psi2: number) => rysy(policzStope(dane({ zestawy: zPsi2(sily(700), sily(500), psi2) })));

function pelzanieZeWzoru(): number {
  const h0 = (B * H * 1e3) / (B + H * 1e3);

  const wilgotnosc = 1 + 0.5 / (0.1 * Math.cbrt(h0));

  return wilgotnosc * (16.8 / Math.sqrt(F_CM)) * (1 / (0.1 + 28 ** 0.2));
}

function szerokoscZeWzoru(M: number, liczba: number) {
  const As = (liczba * Math.PI * SREDNICA ** 2) / 4;

  const alfa = (E_S * (1 + pelzanieZeWzoru())) / E_CM;

  const x = (alfa * As * (Math.sqrt(1 + (2 * B * D) / (alfa * As)) - 1)) / B;

  const sigma = (M * 1e6) / (As * (D - x / 3));

  const ro = As / (B * Math.min(2.5 * (H * 1e3 - D), (H * 1e3 - x) / 3, (H * 1e3) / 2));

  const rozstaw = 3.4 * OTULINA + (0.8 * 0.5 * 0.425 * SREDNICA) / ro;

  const srednio = Math.max(sigma - 0.4 * (F_CTM / ro) * (1 + (E_S / E_CM) * ro), 0.6 * sigma) / E_S;

  return { x, sigma, rozstaw, w: rozstaw * srednio };
}

describe('rysy od spodu stopy, 7.3.4', () => {
  it.each([[10, 1200], [14, 1200], [20, 1600]])('%s prętów, %s kN: strefa ściskana z pełzaniem 7.4.3(5), naprężenie 7.3.4(2), rozstaw (7.11) i szerokość (7.8) jak ze wzorów dla przekroju prostokątnego', (liczba, N) => {
    const r = rysy(policzStope(dane({ zestawy: [zestaw(sily(N))] }, liczba)));

    const zeWzoru = szerokoscZeWzoru(momentWLicu(N), liczba);

    expect(r.M).toBeCloseTo(momentWLicu(N), 9);
    expect(r.rysa?.phi).toBeCloseTo(pelzanieZeWzoru(), 9);
    expect(r.rysa?.faza.x).toBeCloseTo(zeWzoru.x, 6);
    expect(r.rysa?.sigmaS).toBeCloseTo(zeWzoru.sigma, 6);
    expect(r.rysa?.srMax).toBeCloseTo(zeWzoru.rozstaw, 6);
    expect(r.sprawdzenie.wartosc).toBeCloseTo(zeWzoru.w, 9);
    expect(r.sprawdzenie.granica).toBe(0.3);
  });

  it('dopóki naprężenie nie przekracza f_ctm, przekrój jest cały i rys nie ma, 7.1(2)', () => {
    const N = (M_CR * 2 * BOK) / ((BOK - C) / 2) ** 2;

    const [przed, po] = [0.999, 1.001].map((czesc) => rysy(policzStope(dane({ zestawy: [zestaw(sily(czesc * N))] }))));

    expect(przed?.przekroj.Mcr).toBeCloseTo(M_CR, 9);
    expect(przed?.w).toBe(0);
    expect(przed?.sprawdzenie.punkt).toBe('7.1(2)');
    expect(po?.w).toBeGreaterThan(0.1);
  });

  it('beton pęka od całego obciążenia, a szerokość rysy zależy od części, która działa stale, 7.3.1(5)', () => {
    for (const psi2 of [0, 0.3, 1]) {
      const r = zUdzialem(psi2);

      expect(r.MRys).toBeCloseTo(momentWLicu(1200), 9);
      expect(r.M).toBeCloseTo(momentWLicu(700 + psi2 * 500), 9);
    }

    expect(zUdzialem(0.3).w).toBeCloseTo(szerokoscZeWzoru(momentWLicu(850), 10).w, 9);
  });

  it('gdy nie podano, jaka część działa stale, wchodzi całe obciążenie, a program o tym mówi', () => {
    const bez = policzStope(dane({ zestawy: [zestaw(sily(700), sily(500))] }));

    const z = policzStope(dane({ zestawy: zPsi2(sily(700), sily(500), 0.3) }));

    expect(rysy(bez).M).toBeCloseTo(momentWLicu(1200), 9);
    expect(bez.uwagi.some((u) => u.pole === 'sily.psi2')).toBe(true);
    expect(z.uwagi.some((u) => u.pole === 'sily.psi2')).toBe(false);
  });

  it('siły obliczeniowe zamienia się na charakterystyczne średnim współczynnikiem', () => {
    expect(rysy(policzStope(dane({ zestawy: [obliczeniowe(sily(1680), 1.4)] }))).M).toBeCloseTo(momentWLicu(1200), 9);
  });

  it('wyjątkowe obciążenie nie rysuje stopy na co dzień', () => {
    const wyjatkowe = { ...zestaw(sily(3000)), id: 'w', sytuacja: 'wyjatkowa' as const };

    expect(rysy(policzStope(dane({ zestawy: [zestaw(sily(1200)), wyjatkowe] }))).MRys).toBeCloseTo(momentWLicu(1200), 9);
    expect(policzStope(dane({ zestawy: [wyjatkowe] })).sprawdzenia.find((s) => s.id === 'rysyStopy-L')?.status).toBe('nieDotyczy');
  });
});

describe('niska stopa z prętami wysoko', () => {
  const daneNiskiej = stopa({
    L: 1.6, B: 2, h: 0.3, glebokosc: 1, slup: { ksztalt: 'prostokat', L: 250, B: 250 }, zbrojenie: { otulina: 60, dolem: 'L', L: { liczba: 14, srednica: 20 }, B: { liczba: 14, srednica: 16 } }, zestawy: [zestaw(sily(900))],
  });

  const niska = policzStope(daneNiskiej);

  it('pręty ponad pasem h_c,ef nie zagęszczają rys, więc rozstaw to 1,3(h − x), 7.3.4(3) (7.14)', () => {
    const { rysa, przekroj: { h, d }, w } = rysy(niska, 'B');

    const os = h - (rysa?.faza.x ?? 0);

    expect(h - d).toBeGreaterThan(os / 3);
    expect(w).toBeCloseTo(1.3 * os * ((rysa?.sigmaS ?? 0) / E_S) * (os / (os - (h - d))), 9);
  });

  it('kroki kończą się tą samą szerokością, co warunek', () => {
    const [ostatni] = krokiStopy(daneNiskiej, niska).find((q) => q.id === 'rysy')?.czesci[1]?.kroki.slice(-1) ?? [];

    expect(ostatni?.symbol).toBe('w_k');
    expect(ostatni?.wynik).toBeCloseTo(rysy(niska, 'B').w, 12);
  });
});

describe('stopa schodkowa', () => {
  const [DOL, GORA] = [{ L: 3, B: 3, h: 0.35 }, { L: 1.2, B: 1.2, h: 0.35 }];

  const schodkowa = dane({ L: DOL.L, B: DOL.B, h: DOL.h, glebokosc: 1.5, wyzej: [GORA], zestawy: [zestaw(sily(2200))] }, 16);

  const paski = (gora: boolean): { readonly y: number; readonly b: number; readonly dy: number }[] => {
    const [dy, wysokosc] = [0.05, (DOL.h + (gora ? GORA.h : 0)) * 1e3];

    return Array.from({ length: Math.round(wysokosc / dy) }, (_, i) => (i + 0.5) * dy).map((y) => ({ y, dy, b: (y < DOL.h * 1e3 ? DOL.B : GORA.B) * 1e3 }));
  };

  it.each([['pod słupem', true], ['przy krawędzi stopnia', false]])('%s: moment rysujący i naprężenie w prętach zgadzają się z sumą po cienkich paskach', (_, gora) => {
    const lista = paski(gora);

    const [pole, statyczny] = lista.reduce(([s, m], { y, b, dy }) => [s + b * dy, m + b * dy * y], [0, 0]);

    const srodek = statyczny / pole;

    const I = lista.reduce((s, { y, b, dy }) => s + b * dy * (y - srodek) ** 2, 0);

    const w = rysy(policzStope(gora ? { ...schodkowa, stopa: { ...schodkowa.stopa, slup: { ksztalt: 'prostokat', L: 200, B: 200 } } } : { ...schodkowa, stopa: { ...schodkowa.stopa, stopnie: [DOL, { ...GORA, h: 1 }] } }));

    expect(w.podparcie.stopien).toBe(gora ? 1 : 0);
    expect(w.przekroj.Mcr / ((F_CTM * I) / srodek / 1e6)).toBeCloseTo(1, 5);

    const { alfaE = 0, x = 0 } = w.rysa?.faza ?? {};

    const [os, yPretow, As] = [w.przekroj.h - x, w.przekroj.h - w.przekroj.d, w.przekroj.As];

    const sciskane = lista.filter(({ y }) => y > os).reduce((s, { y, b, dy }) => ({ S: s.S + b * dy * (y - os), I: s.I + b * dy * (y - os) ** 2 }), { S: 0, I: 0 });

    expect((alfaE * As * (os - yPretow)) / sciskane.S).toBeCloseTo(1, 2);
    expect(w.rysa?.sigmaS).toBeCloseTo((alfaE * w.M * 1e6 * (os - yPretow)) / (sciskane.I + alfaE * As * (os - yPretow) ** 2), 0);
  });
});

describe('dobór i losowe stopy', () => {
  it('przy stałych wymiarach dobór dokłada prętów, aż rysy się zmieszczą, zamiast podwyższać stopę', () => {
    const { opcje, ...reszta } = dane({ zestawy: [zestaw(sily(1300))] });

    const [luzna, zwykla] = [10, 0.3].map((wMax) => dobierzPretyStopy({ ...reszta, opcje, parametry: { ...reszta.parametry, wMax } })?.wynik);

    expect(luzna && rysy(luzna).w).toBeGreaterThan(0.3);
    expect(zwykla && rysy(zwykla).w).toBeLessThanOrEqual(0.3);
    expect(zwykla?.prety.L.As).toBeGreaterThan(luzna?.prety.L.As ?? Infinity);
  });

  it('dobrana stopa ma rysy w granicy, także gdy całe obciążenie działa stale', () => {
    const r = losowe(7341);

    for (let nr = 0; nr < 25; nr++) {
      const [V, e, bok] = [r.miedzy(200, 1800), r.miedzy(0, 0.1), r.z([300, 400, 500])];

      const dobrana = dobierzStope(stopa({
        L: 2, B: 2, h: 0.5, glebokosc: 1.6, slup: { ksztalt: 'prostokat', L: bok, B: bok }, zestawy: [zestaw(sily(0.7 * V, { ML: 0.7 * V * e }), sily(0.3 * V, { ML: 0.3 * V * e }))],
        grunt: { rodzaj: 'opor', q: r.z([200, 300]), wartosc: 'obliczeniowy' },
      }));

      if (!dobrana.ok) continue;

      for (const k of ['L', 'B'] as const) expect(rysy(dobrana.wynik, k).wytezenie, `stopa ${nr}, ${k}`).toBeLessThanOrEqual(1);
    }
  });

  it('każda stopa, którą program przyjmuje, ma szerokość rys w obu kierunkach', () => {
    const r = losowe(7342);

    for (let nr = 0; nr < 200; nr++) {
      const lawa = r.los() < 0.2;

      const momenty = { ML: lawa ? 0 : r.miedzy(-200, 200), MB: r.miedzy(-200, 200) };

      const w = policzStope(stopa({
        ...(lawa && { rodzaj: 'lawa' }), L: lawa ? 1 : r.miedzy(1, 4), B: r.miedzy(1, 4), h: r.miedzy(0.3, 0.9), slup: lawa ? { ksztalt: 'prostokat', L: 1000, B: 240 } : { ksztalt: 'prostokat', L: 300, B: 400 },
        zestawy: [zestaw(sily(r.miedzy(50, 2500), momenty), sily(r.miedzy(0, 700)))],
      }));

      for (const k of lawa ? (['B'] as const) : (['L', 'B'] as const)) {
        const s = w.sprawdzenia.find((q) => q.id === `rysyStopy-${k}`);

        expect(s?.status === 'nieDotyczy' || (Number.isFinite(s?.wytezenie) && (s?.wytezenie ?? -1) >= 0), `stopa ${nr}, ${k}`).toBe(true);
      }
    }
  });
});
