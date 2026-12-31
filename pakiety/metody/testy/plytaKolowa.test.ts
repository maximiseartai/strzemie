import { describe, expect, it } from 'vitest';
import { losowe } from '../../silnik/testy/pomoc.ts';
import { rozwiazPlyte, sztywnoscPlyty, type BrzegPlyty, type PlytaKolowa, type RozwiazaniePlyty } from '../src/index.ts';

const TIMOSHENKO = 'S. Timoshenko, S. Woinowsky-Krieger, Theory of Plates and Shells, rozdział 3';

const PLYTA: PlytaKolowa = {
  promienM: 3, promienOtworuM: 0, gruboscMm: 200, EGPa: 30, nu: 0.2, brzegi: { wewnetrzny: 'swobodny', zewnetrzny: 'podparty' }, qKNm2: 0, silaWSrodkuKN: 0,
  pierscien: { promienM: 1, pKNm: 0 }, momentyKNm: { wewnetrzny: 0, zewnetrzny: 0 },
};

function policz(zmiana: Partial<PlytaKolowa>): RozwiazaniePlyty {
  const w = rozwiazPlyte({ ...PLYTA, ...zmiana });

  if (!w.ok) throw new Error(w.powod);

  return w.plyta;
}

const zewnetrzny = (brzeg: BrzegPlyty): Pick<PlytaKolowa, 'brzegi'> => ({ brzegi: { wewnetrzny: 'swobodny', zewnetrzny: brzeg } });

const [a, nu, q, P] = [3, 0.2, 8, 50];

const D = (30e6 * 0.2 ** 3) / (12 * (1 - nu ** 2));

describe(TIMOSHENKO, () => {
  it('sztywność Eh³/12(1 − ν²)', () => {
    expect(sztywnoscPlyty(PLYTA)).toBeCloseTo(D, 6);
  });

  it('podparta, obciążenie równomierne: w = (5+ν)qa⁴/64(1+ν)D, M w środku (3+ν)qa²/16', () => {
    const plyta = policz({ qKNm2: q });
    const srodek = plyta.stan(0);

    expect(srodek.ugiecieMm / 1000).toBeCloseTo(((5 + nu) * q * a ** 4) / (64 * (1 + nu) * D), 9);
    expect([srodek.MrKNm, srodek.MfiKNm]).toEqual([expect.closeTo(((3 + nu) * q * a ** 2) / 16, 6), expect.closeTo(((3 + nu) * q * a ** 2) / 16, 6)]);
    expect(plyta.stan(a).MrKNm).toBeCloseTo(0, 9);
    expect(plyta.stan(a).MfiKNm).toBeCloseTo(((1 - nu) * q * a ** 2) / 8, 6);
    expect(plyta.reakcje.zewnetrzna).toBeCloseTo((q * a) / 2, 9);
    expect(srodek.QrKNm).toBe(0);
  });

  it('utwierdzona, obciążenie równomierne: w = qa⁴/64D, na brzegu −qa²/8', () => {
    const plyta = policz({ ...zewnetrzny('utwierdzony'), qKNm2: q });

    expect(plyta.stan(0).ugiecieMm / 1000).toBeCloseTo((q * a ** 4) / (64 * D), 9);
    expect(plyta.stan(0).MrKNm).toBeCloseTo(((1 + nu) * q * a ** 2) / 16, 6);
    expect(plyta.stan(a).MrKNm).toBeCloseTo((-q * a ** 2) / 8, 6);
    expect(plyta.stan(a).MfiKNm).toBeCloseTo((-nu * q * a ** 2) / 8, 6);
  });

  it('siła w środku: Pa²/16πD przy utwierdzeniu i (3+ν)Pa²/16π(1+ν)D przy podparciu', () => {
    expect(policz({ ...zewnetrzny('utwierdzony'), silaWSrodkuKN: P }).stan(0).ugiecieMm / 1000).toBeCloseTo((P * a ** 2) / (16 * Math.PI * D), 9);
    expect(policz({ silaWSrodkuKN: P }).stan(0).ugiecieMm / 1000).toBeCloseTo(((3 + nu) * P * a ** 2) / (16 * Math.PI * (1 + nu) * D), 9);
    expect(policz({ silaWSrodkuKN: P }).stan(1.5).QrKNm).toBeCloseTo(-P / (2 * Math.PI * 1.5), 9);
  });

  it('moment na brzegu płyty podpartej: wszędzie M_r = M_φ = M', () => {
    const plyta = policz({ momentyKNm: { wewnetrzny: 0, zewnetrzny: 12 } });

    for (const r of [0, 1, 2.9]) {
      const { MrKNm, MfiKNm, QrKNm } = plyta.stan(r);

      expect([MrKNm, MfiKNm, QrKNm]).toEqual([expect.closeTo(12, 8), expect.closeTo(12, 8), expect.closeTo(0, 9)]);
    }
  });

  it('pierścień z momentami na obu brzegach: wzór na M_r z rozdziału o płycie z otworem', () => {
    const [b, M1, M2] = [1, 9, 4];
    const plyta = policz({ promienOtworuM: b, momentyKNm: { wewnetrzny: M1, zewnetrzny: M2 } });
    const r = 1.7;

    expect(plyta.stan(r).MrKNm).toBeCloseTo((a ** 2 * M2 - b ** 2 * M1) / (a ** 2 - b ** 2) - (a ** 2 * b ** 2 * (M2 - M1)) / (r ** 2 * (a ** 2 - b ** 2)), 8);
  });
});

const KROKOW = 4000;

interface NaBrzegu {
  wMm: number;
  Mr: number;
}

function rungeKutta(p: PlytaKolowa, plyta: RozwiazaniePlyty): NaBrzegu {
  const { promienM: R, promienOtworuM: b } = p;
  const sztywnosc = plyta.sztywnoscKNm;
  const poczatek = plyta.stan(b);
  const V = plyta.reakcje.wewnetrzna ?? 0;
  const sila = (r: number): number => -(p.qKNm2 * (r ** 2 - b ** 2)) / (2 * r) + (V * b) / r - (r > p.pierscien.promienM ? (p.pierscien.pKNm * p.pierscien.promienM) / r : 0);
  const [dr, eps] = [(R - b) / KROKOW, 1e-6];
  let [w, fi, Mr] = [poczatek.ugiecieMm / 1000, (plyta.stan(b + eps).ugiecieMm - poczatek.ugiecieMm) / 1000 / eps, poczatek.MrKNm];

  const pochodne = ({ r, f, M }: { r: number; f: number; M: number }): readonly [number, number, number] => {
    const krzywizna = -M / sztywnosc - (p.nu * f) / r;
    const Mfi = -sztywnosc * (f / r + p.nu * krzywizna);

    return [f, krzywizna, sila(r) - (M - Mfi) / r];
  };

  for (let i = 0; i < KROKOW; i++) {
    const r = b + i * dr;
    const k1 = pochodne({ r, f: fi, M: Mr });
    const k2 = pochodne({ r: r + dr / 2, f: fi + (dr / 2) * k1[1], M: Mr + (dr / 2) * k1[2] });
    const k3 = pochodne({ r: r + dr / 2, f: fi + (dr / 2) * k2[1], M: Mr + (dr / 2) * k2[2] });
    const k4 = pochodne({ r: r + dr, f: fi + dr * k3[1], M: Mr + dr * k3[2] });
    [w, fi, Mr] = [w + (dr / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]), fi + (dr / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]), Mr + (dr / 6) * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2])];
  }

  return { wMm: 1000 * w, Mr };
}

describe('dowolny pierścień', () => {
  it('losowe brzegi i obciążenia: równania równowagi całkowane krok po kroku od otworu dochodzą do warunków na brzegu zewnętrznym', () => {
    const r = losowe(71);

    for (let i = 0; i < 40; i++) {
      const promienM = r.miedzy(2, 6);
      const promienOtworuM = r.miedzy(0.2, 0.6) * promienM;
      const brzegi = r.z<PlytaKolowa['brzegi']>([{ wewnetrzny: 'swobodny', zewnetrzny: 'podparty' }, { wewnetrzny: 'swobodny', zewnetrzny: 'utwierdzony' }, { wewnetrzny: 'utwierdzony', zewnetrzny: 'swobodny' }, { wewnetrzny: 'podparty', zewnetrzny: 'podparty' }, { wewnetrzny: 'utwierdzony', zewnetrzny: 'podparty' }]);

      const p: PlytaKolowa = {
        promienM, promienOtworuM, brzegi, gruboscMm: r.miedzy(100, 400), EGPa: r.miedzy(10, 210), nu: r.miedzy(0, 0.35), qKNm2: r.miedzy(0, 20), silaWSrodkuKN: 0,
        pierscien: { promienM: r.miedzy(promienOtworuM, promienM), pKNm: r.miedzy(0, 30) }, momentyKNm: { wewnetrzny: r.miedzy(-10, 10), zewnetrzny: r.miedzy(-10, 10) },
      };

      const plyta = policz(p);
      const calka = rungeKutta(p, plyta);
      const najwiekszeW = Math.max(...Array.from({ length: 20 }, (_, k) => Math.abs(plyta.stan(promienOtworuM + ((promienM - promienOtworuM) * k) / 19).ugiecieMm)));
      const brzeg = plyta.stan(promienM);

      expect(Math.abs(calka.wMm - brzeg.ugiecieMm) / najwiekszeW, `płyta ${i}`).toBeLessThan(5e-3);
      expect(Math.abs(calka.Mr - brzeg.MrKNm), `płyta ${i}`).toBeLessThan(0.05 + 5e-3 * Math.abs(plyta.stan(promienOtworuM).MfiKNm));

      const otwor = plyta.stan(promienOtworuM);

      if (brzegi.wewnetrzny === 'swobodny') expect(otwor.QrKNm).toBeCloseTo(0, 6);
      else expect(otwor.ugiecieMm).toBeCloseTo(0, 7);

      if (brzegi.wewnetrzny === 'utwierdzony') expect(otwor.MfiKNm).toBeCloseTo(p.nu * otwor.MrKNm, 5);
      else expect(otwor.MrKNm).toBeCloseTo(p.momentyKNm.wewnetrzny, 6);

      if (brzegi.zewnetrzny !== 'swobodny') expect(brzeg.ugiecieMm).toBeCloseTo(0, 7);

      if (brzegi.zewnetrzny !== 'utwierdzony') expect(brzeg.MrKNm).toBeCloseTo(p.momentyKNm.zewnetrzny, 6);
    }
  });

  it('losowe układy: reakcje obu brzegów niosą całe obciążenie', () => {
    const r = losowe(72);

    for (let i = 0; i < 40; i++) {
      const promienM = r.miedzy(2, 6);
      const promienOtworuM = r.z([0, r.miedzy(0.2, 0.6) * promienM]);
      const { reakcje, obciazenieKN } = policz({ promienM, promienOtworuM, brzegi: { wewnetrzny: r.z(['podparty', 'swobodny', 'utwierdzony']), zewnetrzny: r.z(['podparty', 'utwierdzony']) }, qKNm2: r.miedzy(0, 20), silaWSrodkuKN: r.miedzy(0, 50), pierscien: { promienM: r.miedzy(0.7, 1) * promienM, pKNm: r.miedzy(0, 30) } });

      expect(2 * Math.PI * (promienM * (reakcje.zewnetrzna ?? 0) + promienOtworuM * (reakcje.wewnetrzna ?? 0))).toBeCloseTo(obciazenieKN, 6);
    }
  });
});

it('płyta, której nic nie trzyma, i otwór większy od płyty dostają powód', () => {
  expect(rozwiazPlyte({ ...PLYTA, ...zewnetrzny('swobodny') })).toEqual({ ok: false, powod: 'bezPodpory' });
  expect(rozwiazPlyte({ ...PLYTA, promienOtworuM: 3 })).toEqual({ ok: false, powod: 'wymiary' });
});
