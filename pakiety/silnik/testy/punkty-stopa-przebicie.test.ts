import { describe, expect, it } from 'vitest';

import { policzStope, przebicieNaObwodzie, type ObwodPrzebicia } from '../src/stopa/index.ts';

import { obliczeniowe, sily, stopa, type Zadanie } from './stopa-pomoc.ts';

const [BOK, H, SLUP, OTULINA, FI, LICZBA] = [2, 0.5, 0.4, 50, 16, 10];

const [F_CK, GAMMA_C, F_YD] = [25, 1.4, 500 / 1.15];

const F_CD = F_CK / GAMMA_C;

const [D_L, D_B] = [H * 1e3 - OTULINA - FI / 2, H * 1e3 - OTULINA - 1.5 * FI];

const D = (D_L + D_B) / 2;

const AS = (LICZBA * Math.PI * FI ** 2) / 4;

const RO = AS / (BOK * 1e3 * Math.sqrt(D_L * D_B));

const K = 1 + Math.sqrt(200 / D);

const V_RD_C = Math.max((0.18 / GAMMA_C) * K * Math.cbrt(100 * RO * F_CK), 0.035 * K ** 1.5 * Math.sqrt(F_CK));

const V_RD_MAX = 0.4 * 0.6 * (1 - F_CK / 250) * F_CD;

const V = 1200;

const dane = (zmiany: Partial<Zadanie> = {}) => stopa({ L: BOK, B: BOK, h: H, slup: { ksztalt: 'prostokat', L: SLUP * 1e3, B: SLUP * 1e3 }, zestawy: [obliczeniowe(sily(V))], ...zmiany });

function naObwodzie(a: number, zmiany: Partial<Zadanie> = {}): ObwodPrzebicia {
  const d = dane(zmiany);

  const { ciezar, kombinacje: [kombinacja] } = policzStope(d);

  const obwod = kombinacja && przebicieNaObwodzie(d, ciezar, kombinacja, a);

  if (!obwod) {
    throw new Error('Obwód ma się policzyć.');
  }

  return obwod;
}

function przebicie(zmiany: Partial<Zadanie> = {}) {
  const w = policzStope(dane(zmiany)).przebicie;

  if (!w?.krytyczny) {
    throw new Error('Stopa ma mieć obwód, który decyduje.');
  }

  return { ...w, krytyczny: w.krytyczny };
}

const poleKwadratu = (a: number): number => SLUP ** 2 + 4 * SLUP * a + Math.PI * a ** 2;

const obwodKwadratu = (a: number): number => 4 * SLUP + 2 * Math.PI * a;

describe('przebicie stopy siłą w środku', () => {
  it.each([[0.2], [0.45], [0.75]])('%f m od lica: grunt wewnątrz obwodu odejmuje się od siły, a nośność rośnie jak 2d/a, 6.4.4(2)', (a) => {
    const o = naObwodzie(a);

    const przebijajaca = V * (1 - poleKwadratu(a) / BOK ** 2);

    expect(o.u).toBeCloseTo(obwodKwadratu(a), 9);
    expect(o.VEdRed).toBeCloseTo(przebijajaca, 6);
    expect(o.vEd).toBeCloseTo((przebijajaca * 1e3) / (obwodKwadratu(a) * 1e3 * D), 9);
    expect(o.vRd).toBeCloseTo((V_RD_C * 2 * D) / (a * 1e3), 9);
  });

  it('w odległości 2d nośność jest zwykłą nośnością płyty, 6.4.4(1)', () => {
    expect(naObwodzie((2 * D) / 1e3, { L: 4, B: 4 }).vRd / przebicie({ L: 4, B: 4 }).vRdc).toBeCloseTo(1, 9);
  });

  it('program znajduje najgorszy obwód bliżej niż 2d, 6.4.4(2): tyle samo wychodzi z przeglądu co milimetr', () => {
    const wytezenie = (a: number): number => (V * (1 - poleKwadratu(a) / BOK ** 2) * a * 1e3) / (obwodKwadratu(a) * D * V_RD_C * 2 * D);

    const doKrawedzi = (BOK - SLUP) / 2;

    const najgorsze = Math.max(...Array.from({ length: Math.round(doKrawedzi * 1000) - 50 }, (_, i) => wytezenie(0.05 + i / 1000)));

    const { krytyczny } = przebicie();

    expect(krytyczny.a).toBeLessThan((2 * D) / 1e3);
    expect(krytyczny.wytezenie / najgorsze).toBeCloseTo(1, 4);
  });

  it('przy licu cała siła na obwodzie słupa, a beton ma 0,4·ν·f_cd, 6.4.5(3)', () => {
    const { lico } = przebicie();

    expect(lico.u).toBeCloseTo(4 * SLUP, 9);
    expect(lico.vEd).toBeCloseTo((V * 1e3) / (4 * SLUP * 1e3 * D), 9);
    expect(lico.vRd).toBeCloseTo(V_RD_MAX, 9);
  });

  it('okrągły słup: obwód jest kołem, 6.4.2(1)', () => {
    const [a, srednica] = [0.3, 400];

    const o = naObwodzie(a, { slup: { ksztalt: 'kolo', srednica } });

    const r = srednica / 2e3 + a;

    expect(o.u).toBeCloseTo(2 * Math.PI * r, 9);
    expect(o.VEdRed).toBeCloseTo(V * (1 - (Math.PI * r ** 2) / BOK ** 2), 6);
  });

  it('obwód, który wychodzi za krawędź, liczy się tylko w stopie, 6.4.2', () => {
    const [waska, a] = [1, 0.35];

    const doKrawedzi = (waska - SLUP) / 2;

    const lukWStopie = a * (Math.PI / 2 - Math.acos(doKrawedzi / a));

    const o = naObwodzie(a, { L: waska, B: 3 });

    expect(o.caly).toBe(false);
    expect(o.u).toBeCloseTo(2 * SLUP + 4 * lukWStopie, 6);
  });
});

describe('przebicie stopy siłą z momentem', () => {
  const M = 150;

  const zMomentem = { zestawy: [obliczeniowe(sily(V, { ML: M }))] };

  it.each([
    ['kwadratowy', 0.4, 0.4, 0.6],
    ['dwa razy dłuższy w kierunku momentu', 0.6, 0.3, 0.7],
    ['dwa razy krótszy w kierunku momentu', 0.3, 0.6, 0.45],
    ['między wierszami tablicy', 0.45, 0.3, 0.65],
  ])('słup %s: β z (6.51), W z (6.41) dla odległości a, k z tablicy 6.1', (_, c1, c2, k) => {
    const a = 0.4;

    const o = naObwodzie(a, { ...zMomentem, slup: { ksztalt: 'prostokat', L: c1 * 1e3, B: c2 * 1e3 } });

    const u = 2 * (c1 + c2) + 2 * Math.PI * a;

    const W = c1 ** 2 / 2 + c1 * c2 + 2 * c2 * a + 4 * a ** 2 + Math.PI * a * c1;

    const przebijajaca = V * (1 - (c1 * c2 + 2 * a * (c1 + c2) + Math.PI * a ** 2) / BOK ** 2);

    expect(o.W.L).toBeCloseTo(W, 9);
    expect(o.beta).toBeCloseTo(1 + (k * M * u) / (przebijajaca * W), 9);
    expect(o.vEd).toBeCloseTo((o.beta * przebijajaca) / (u * D), 9);
  });

  it('okrągły słup: na obwodzie 2d ten sam wynik daje β = 1 + 0,6·π·e/(D + 4d), 6.4.3(3), wzór (6.42)', () => {
    const [srednica, a] = [400, (2 * D) / 1e3];

    const o = naObwodzie(a, { ...zMomentem, L: 4, B: 4, slup: { ksztalt: 'kolo', srednica } });

    expect(o.beta).toBeCloseTo(1 + (0.6 * Math.PI * (M / o.VEdRed)) / (srednica / 1e3 + 2 * a), 9);
  });

  it('przy licu moment też dociska jedną stronę słupa, 6.4.5(3)', () => {
    const { lico } = przebicie(zMomentem);

    const [u, W] = [4 * SLUP, 1.5 * SLUP ** 2];

    expect(lico.beta).toBeCloseTo(1 + (0.6 * M * u) / (V * W), 9);
  });
});

const wymagane = (wZlymMiejscu: number, d: number) => {
  const odpor = (V / BOK ** 2) * wZlymMiejscu * BOK;

  const ramie = (BOK - SLUP) / 2 + 0.15 * SLUP - wZlymMiejscu / 2;

  const sila = (odpor * ramie) / (0.9 * (d / 1e3));

  const przyczepnosc = 2.25 * (0.7 * 0.3 * Math.cbrt(F_CK ** 2)) / GAMMA_C;

  return { odpor, ramie, sila, podstawowa: ((FI / 4) * (sila * 1e3)) / AS / przyczepnosc };
};

describe('zakotwienie prętów przy krawędzi, 9.8.2.2', () => {
  const zakotwienie = (() => {
    const z = policzStope(dane()).zakotwienie.L;

    if (!z) {
      throw new Error('Zakotwienie ma się policzyć.');
    }

    return z;
  })();

  it('siła w prętach to odpór za rysą razy jego ramię do punktu 0,15 szerokości słupa za licem, przez 0,9·d, 9.8.2.2(2) i 9.8.2.2(3)', () => {
    const w = wymagane(zakotwienie.x, D_L);

    expect(zakotwienie.R).toBeCloseTo(w.odpor, 6);
    expect(zakotwienie.ze).toBeCloseTo(w.ramie, 9);
    expect(zakotwienie.Fs).toBeCloseTo(w.sila, 6);
    expect(zakotwienie.lbrqd).toBeCloseTo(w.podstawowa, 6);
  });

  it('najbliższa krawędzi rysa jest w połowie wysokości stopy, a prosty pręt kończy się przed nią o otulinę, 9.8.2.2(4), rys. 9.13', () => {
    expect(zakotwienie.x).toBeGreaterThanOrEqual(H / 2);
    expect(zakotwienie.dostepne).toBeCloseTo(zakotwienie.x * 1e3 - OTULINA, 9);
    expect(zakotwienie.wytezenie).toBeCloseTo(zakotwienie.lbd / zakotwienie.dostepne, 9);
  });

  it('żadna inna rysa nie jest gorsza, 9.8.2.2(1)', () => {
    const najmniej = Math.max(10 * FI, 100);

    const wykorzystanie = (x: number): number => Math.max((zakotwienie.alfa * wymagane(x, D_L).podstawowa), 0.3 * wymagane(x, D_L).podstawowa, najmniej) / (x * 1e3 - OTULINA);

    const wszystkie = Array.from({ length: 60 }, (_, i) => wykorzystanie(H / 2 + (i * ((BOK - SLUP) / 2 + 0.15 * SLUP - H / 2)) / 59));

    expect(zakotwienie.wytezenie / Math.max(...wszystkie)).toBeCloseTo(1, 2);
  });

  it('zginanie liczy się w tym samym przekroju: moment wspornika sięga 0,15 szerokości słupa za lico, 9.8.2.2(3)', () => {
    const { zginanie } = policzStope(dane({ opcje: { przekroj: 'wGlebi', wsporniki: 'prostokatne' } }));

    const wysieg = (BOK - SLUP) / 2 + 0.15 * SLUP;

    expect(zginanie.L?.M).toBeCloseTo(((V / BOK) * wysieg ** 2) / 2, 6);
    expect(zginanie.L?.As).toBeGreaterThan(((zginanie.L?.M ?? 0) * 1e6) / (D_L * F_YD));
  });
});
