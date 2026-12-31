import { describe, expect, it } from 'vitest';

import { krokiSlupa, policzSlup, type DaneSlupa } from '../src/index.ts';
import { geometriaSlupa, materialySlupa, nosnoscPrzySile, wymiarujSlup } from '../src/slup/index.ts';

import { boki, slup, zbrojenie, zestaw } from './slup-pomoc.ts';

const [B, H, OTULINA, FI] = [300, 400, 35, 20];

const [F_CD, F_YD, E_S] = [30 / 1.4, 500 / 1.15, 200_000];

const [EPS_C2, EPS_CU, LAMBDA] = [0.002, 0.0035, 0.8];

const A = OTULINA + 8 + FI / 2;

const D = H - A;

const AS_RZEDU = 2 * ((Math.PI * FI ** 2) / 4);

const [AS, AC] = [2 * AS_RZEDU, B * H];

const dane = (zmiany: Partial<Parameters<typeof slup>[0]> = {}): DaneSlupa =>
  slup({ przekroj: { ksztalt: 'prostokat', b: B, h: H }, prety: zbrojenie(boki(2, FI), OTULINA), zestawy: [zestaw(500, [40, 40])], ...zmiany });

const wStali = (eps: number): number => Math.max(-F_YD, Math.min(F_YD, E_S * eps));

const wBetonie = (eps: number): number => (eps <= 0 ? 0 : F_CD * (1 - (1 - Math.min(1, eps / EPS_C2)) ** 2));

function zRownowagi(odksztalcenie: (odGory: number) => number): { readonly N: number; readonly M: number } {
  const PASM = 4000;

  const beton = Array.from({ length: PASM }, (_, i) => {
    const odGory = ((i + 0.5) * H) / PASM;

    return { odGory, sila: (wBetonie(odksztalcenie(odGory)) * B * H) / PASM };
  });

  const prety = [A, D].map((odGory) => ({ odGory, sila: AS_RZEDU * (wStali(odksztalcenie(odGory)) - wBetonie(odksztalcenie(odGory))) }));

  return [...beton, ...prety].reduce((s, { odGory, sila }) => ({ N: s.N + sila / 1e3, M: s.M + (sila * (H / 2 - odGory)) / 1e6 }), { N: 0, M: 0 });
}

const obrotWokolKrawedzi = (x: number) => (odGory: number): number => EPS_CU * (1 - odGory / x);

const obrotWokolPunktuC = (x: number) => (odGory: number): number => (EPS_C2 * (x - odGory)) / (x - (1 - EPS_C2 / EPS_CU) * H);

const momentPrzySile = (N: number): number => nosnoscPrzySile(geometriaSlupa(dane()), materialySlupa(dane(), 'trwala'), N, 1, 0).MRd;

describe('nośność przekroju z siłą i momentem, 6.1', () => {
  it('samo ściskanie, 6.1(5): beton skraca się o 2‰, więc stal ma najwyżej 400 MPa, a nie f_yd', () => {
    const { sprawdzenia } = policzSlup(dane({ zestawy: [zestaw(1000)] }));

    expect(sprawdzenia.find(({ id }) => id === 'silaSlupa')?.granica).toBeCloseTo((F_CD * (AC - AS) + E_S * EPS_C2 * AS) / 1e3, 3);
  });

  it.each([
    ['pręty rozciągane płyną', 120],
    ['pręty zaczynają płynąć dokładnie wtedy, gdy kruszy się beton', (D * EPS_CU) / (EPS_CU + F_YD / E_S)],
    ['pręty rozciągane jeszcze nie płyną', 260],
    ['oś obojętna w dolnych prętach', D],
  ])('przekroje zostają płaskie, a beton przy krawędzi skraca się o 3,5‰, 6.1(2) i 6.1(3): %s', (_, x) => {
    const { N, M } = zRownowagi(obrotWokolKrawedzi(x));

    expect(momentPrzySile(N) / M).toBeCloseTo(1, 4);
  });

  it.each([[1.2], [2]])('cały przekrój ściskany, oś obojętna %f wysokości od krawędzi: 2‰ w 3/7 wysokości, 6.1(3), rys. 6.1', (razy) => {
    const { N, M } = zRownowagi(obrotWokolPunktuC(razy * H));

    expect(momentPrzySile(N) / M).toBeCloseTo(1, 3);
  });
});

const wymiaruj = (N: number, M: number) => {
  const w = wymiarujSlup(dane(), 'trwala', 'pion', N, M, 'symetryczne');

  if (w === null) {
    throw new Error('Słup ma się dać zazbroić.');
  }

  return w;
};

describe('zbrojenie od siły i momentu, prostokątny wykres 3.1.7(3)', () => {
  it('granica dużego mimośrodu to 0,8·ε_cu/(ε_cu + ε_yd)', () => {
    expect(wymiaruj(800, 200).xiEffLim).toBeCloseTo((LAMBDA * EPS_CU) / (EPS_CU + F_YD / E_S), 9);
  });

  it('duży mimośród: siły w prętach się znoszą, a pole wychodzi z momentu względem prętów rozciąganych', () => {
    const [N, M] = [800, 200];

    const xEff = (N * 1e3) / (F_CD * B);

    const odPretow = (M * 1e3) / N + H / 2 - A;

    const w = wymiaruj(N, M);

    expect(w.mimosrod).toBe('duzy');
    expect(w.As1).toBeCloseTo((N * 1e3 * odPretow - F_CD * B * xEff * (D - xEff / 2)) / (F_YD * (D - A)), 6);
    expect(w.As2).toBe(w.As1);
  });

  it.each([[2000, 160], [2300, 184], [2800, 420]])('mały mimośród, N = %i kN i M = %i kNm: naprężenia wynikają z położenia osi, a siły i momenty się równoważą', (N, M) => {
    const w = wymiaruj(N, M);

    const x = w.xEff / LAMBDA;

    const [rozciagane, sciskane] = [wStali(-obrotWokolKrawedzi(x)(D)), wStali(obrotWokolKrawedzi(x)(A))];

    const beton = F_CD * B * w.xEff;

    expect(w.mimosrod).toBe('maly');
    expect((beton + w.As1 * (sciskane - rozciagane)) / 1e3).toBeCloseTo(N, 3);
    expect((beton * (H / 2 - w.xEff / 2) + w.As1 * (sciskane + rozciagane) * (H / 2 - A)) / 1e6).toBeCloseTo(M, 3);
  });
});

const ukosne = (N: number, [pion, bok]: readonly [number, number], zmiany: Partial<Parameters<typeof slup>[0]> = {}) => {
  const [wynik] = policzSlup(dane({ zestawy: [zestaw(N, [pion, pion], [bok, bok])], l0: 1, ...zmiany })).zestawy;

  if (wynik === undefined) {
    throw new Error('Zestaw ma się policzyć.');
  }

  return wynik.ukosne;
};

describe('zginanie w dwóch kierunkach, 5.8.9', () => {
  const N_RD = (AC * F_CD + AS * F_YD) / 1e3;

  it('imperfekcja stoi tylko w jednym kierunku, tym gorszym, 5.8.9(2)', () => {
    const N = 800;

    const u = ukosne(N, [60, 30]);

    const zImperfekcja = (N * (1 / 200) * 1) / 2;

    const przyrosty = [Math.abs(u.MEd.pion) - 60, Math.abs(u.MEd.bok) - 30].toSorted((a, b) => a - b);

    expect(przyrosty[0]).toBeCloseTo(0, 9);
    expect(przyrosty[1]).toBeCloseTo(zImperfekcja, 9);
  });

  it.each([
    ['mimośrody 1 : 11, wolno pominąć', [60, 4], true],
    ['mimośrody 1 : 3, nie wolno', [60, 15], false],
    ['mały moment w drugą stronę też wolno pominąć', [6, 45], true],
  ] as const)('zginania ukośnego nie trzeba sprawdzać do stosunku 0,2, 5.8.9(3): %s', (_, momenty, wolno) => {
    const u = ukosne(800, momenty);

    const [wzdluzH, wzdluzB] = [Math.abs(u.MEd.pion) / H, Math.abs(u.MEd.bok) / B];

    expect(u.mimosrody).toBeCloseTo(Math.min(wzdluzH, wzdluzB) / Math.max(wzdluzH, wzdluzB), 9);
    expect(u.wolnoPominac).toBe(wolno);
  });

  it.each([[1.99, true], [2.01, false]])('ale tylko wtedy, gdy smukłości różnią się najwyżej dwa razy, 5.8.9(3): %f', (razy, wolno) => {
    const u = ukosne(800, [60, 0], { l0: [1, (razy * B) / H] });

    expect(u.smuklosci).toBeCloseTo(razy, 9);
    expect(u.wolnoPominac).toBe(wolno);
  });

  it.each([[0.05, 1], [0.1, 1], [0.4, 1.25], [0.7, 1.5], [0.85, 1.75]])('przy N/N_Rd = %f wykładnik w prostokącie to %f, 5.8.9(4)', (czesc, a) => {
    const u = ukosne(czesc * N_RD, [10, 10]);

    expect(u.NRd).toBeCloseTo(N_RD, 6);
    expect(u.a).toBeCloseTo(a, 9);
    expect(u.suma).toBeCloseTo((Math.abs(u.MEd.pion) / u.MRd.pion) ** a + (Math.abs(u.MEd.bok) / u.MRd.bok) ** a, 9);
  });

  it('w kole wykładnik to zawsze 2, 5.8.9(4)', () => {
    expect(ukosne(300, [10, 10], { przekroj: { ksztalt: 'kolo', srednica: 400 }, prety: zbrojenie({ uklad: 'okrag', liczba: 8, srednica: 16 }, OTULINA) }).a).toBe(2);
  });

  it('symbol i wzór stosunku mimośrodów mówią o tych samych wymiarach', () => {
    const d = dane({ zestawy: [zestaw(800, [60, 60], [15, 15])] });

    const krok = krokiSlupa(d, policzSlup(d)).flatMap(({ czesci }) => czesci.flatMap(({ kroki }) => kroki)).find(({ punkt }) => punkt.includes('(5.38b)'));

    expect(krok?.symbol).toBe(String.raw`\frac{e_y/b}{e_z/h}`);
  });
});

const kroki = (d: DaneSlupa) => krokiSlupa(d, policzSlup(d)).flatMap(({ czesci }) => czesci.flatMap((czesc) => czesc.kroki));

describe('siła poprzeczna, stopień zbrojenia i otulina słupa', () => {
  it.each([[[40, -20], 15], [[40, 40], 0], [[0, 60], 15]] as const)('bez obciążenia na wysokości siła poprzeczna to różnica momentów przez wysokość, 6.2.1: %j', (momenty, V) => {
    const [wynik] = policzSlup(dane({ zestawy: [zestaw(500, momenty)], l: 4 })).zestawy;

    expect(wynik?.scinanie.pion.VEd).toBeCloseTo(V, 9);
  });

  it('stopień zbrojenia to pole wszystkich prętów przez pole betonu, 9.5.2', () => {
    expect(kroki(dane()).find(({ symbol }) => symbol === String.raw`\rho`)?.wynik).toBeCloseTo((100 * AS) / AC, 9);
  });

  it.each([
    ['decyduje strzemię, a potem najmniejsze 10 mm', 16, 'XC1', 10 + 10],
    ['gruby pręt musi mieć otulinę równą swojej średnicy, 32 mm, pomniejszoną o strzemię', 32, 'XC1', 32 + 10 - 8],
    ['w wilgoci decyduje trwałość, tabl. 4.4N', 16, 'XC3', 25 + 10],
  ] as const)('otulina strzemienia, 4.4.1 i 4.4.1.1(2): %s', (_, srednica, ekspozycja, otulina) => {
    const d = dane({ prety: zbrojenie(boki(2, srednica), OTULINA) });

    const { sprawdzenia } = policzSlup({ ...d, srodowisko: { ...d.srodowisko, ekspozycja } });

    expect(sprawdzenia.find(({ id }) => id === 'otulinaSlupa')?.granica).toBe(otulina);
  });
});
