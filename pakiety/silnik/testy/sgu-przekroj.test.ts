/** Równowaga przekroju sprawdzana niezależnie: test sam całkuje naprężenia po włóknach, z wzorów normy zapisanych od nowa. */
import { describe, expect, it } from 'vitest';
import {
  GATUNKI_STALI, KLASY_BETONU, nowyProjekt, zbudujModel, type Model, type Projekt, type StanPrzekroju,
} from '../src/index.ts';
import { krzywaMK } from '../src/nieliniowa/krzywa-mk.ts';
import { stanPrzekroju, type PrawoMaterialu } from '../src/sgu/stan-przekroju.ts';

/** Mulberry32, żeby przekroje były losowe, ale zawsze te same. */
function losowe(ziarno: number) {
  let a = ziarno;
  const u = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
  return { miedzy: (od: number, do_: number) => od + (do_ - od) * u(), wybierz: <T,>(z: readonly T[]): T => z[Math.floor(u() * z.length)]! };
}

/** Naprężenie w betonie zarysowanym. Ściskanie ujemne. */
function beton({ beton: b, projekt: { parametry: p } }: Model, prawo: PrawoMaterialu, eps: number): number {
  if (eps >= 0) return 0;
  const e = -eps;
  switch (prawo.rodzaj) {
    case 'liniowe': return -(200_000 / prawo.alfaE) * e;
    case 'obliczeniowe': return -((p.alfaCC * b.fck) / p.gammaC) * (e >= b.epsC2 ? 1 : 1 - (1 - e / b.epsC2) ** b.n);
    case 'srednie': {
      const eta = e / b.epsC1;
      const k = (1.05 * b.Ecm * b.epsC1) / b.fcm;
      return (-b.fcm * (k * eta - eta ** 2)) / (1 + (k - 2) * eta);
    }
  }
}

function stal({ stal: s, projekt: { parametry: p } }: Model, prawo: PrawoMaterialu, eps: number): number {
  const e = Math.abs(eps);
  const znak = Math.sign(eps);
  switch (prawo.rodzaj) {
    case 'liniowe': return 200_000 * eps;
    case 'obliczeniowe': return znak * Math.min(200_000 * e, s.fyk / p.gammaS);
    case 'srednie': {
      const ey = s.fyk / 200_000;
      return znak * (e <= ey ? 200_000 * e : s.fyk * (1 + ((s.k - 1) * (e - ey)) / (s.epsUk - ey)));
    }
  }
}

/** Siła (kN) i moment (kNm) z rozkładu odkształceń, który podał silnik. */
function calkaWlokien(model: Model, stan: StanPrzekroju, prawo: PrawoMaterialu): { N: number; M: number; sciskanie: number } {
  const { h, pasma } = model.geometria;
  const dol = stan.beton[0]!.epsilon / 1000;
  const gora = stan.beton[stan.beton.length - 1]!.epsilon / 1000;
  const eps = (y: number) => dol + ((gora - dol) * y) / h;
  const suma = { N: 0, M: 0, sciskanie: 0 };
  const dodaj = (sila: number, y: number) => {
    suma.N += sila / 1e3;
    suma.M += (sila * (h / 2 - y)) / 1e6;
    if (sila < 0) suma.sciskanie -= sila / 1e3;
  };
  const WLOKIEN = 20_000;
  for (const { y0, y1, b } of pasma) {
    const dy = (y1 - y0) / WLOKIEN;
    for (let i = 0; i < WLOKIEN; i++) {
      const y = y0 + (i + 0.5) * dy;
      dodaj(beton(model, prawo, eps(y)) * b * dy, y);
    }
  }
  for (const { y, srednica } of stan.prety) {
    const As = (Math.PI * srednica ** 2) / 4;
    dodaj((stal(model, prawo, eps(y)) - beton(model, prawo, eps(y))) * As, y);
  }
  return suma;
}

function losowyProjekt(r: ReturnType<typeof losowe>): Projekt {
  const p = nowyProjekt();
  const h = Math.round(r.miedzy(250, 900));
  const b = Math.round(r.miedzy(200, 450));
  p.przekroj = r.wybierz([true, false])
    ? { ksztalt: 'prostokat', b, h }
    : { ksztalt: 'teowy', bw: b, h, bf: b + Math.round(r.miedzy(50, 1200)), hf: Math.round(r.miedzy(60, h / 3)), polka: r.wybierz(['gora', 'dol']) };
  p.materialy.beton = r.wybierz(KLASY_BETONU);
  p.materialy.stalPodluzna = r.wybierz(GATUNKI_STALI);
  const grupa = (id: string, polozenie: 'dol' | 'gora' | 'bok', warstwa: number, liczba: number) =>
    ({ id, polozenie, warstwa, liczba, srednica: r.wybierz([12, 16, 20, 25, 32]), odX: 0, doX: 6 });
  p.zbrojenie.prety = [
    grupa('d1', 'dol', 1, r.wybierz([2, 3, 4, 5])), grupa('g1', 'gora', 1, r.wybierz([2, 3, 4])),
    ...(r.wybierz([true, false]) ? [grupa('d2', 'dol', 2, 2)] : []),
    ...(r.wybierz([true, false]) ? [grupa('b', 'bok', 1, 4)] : []),
  ];
  return p;
}

const PRAWA: PrawoMaterialu[] = [{ rodzaj: 'liniowe', alfaE: 6 }, { rodzaj: 'liniowe', alfaE: 20 }, { rodzaj: 'obliczeniowe' }, { rodzaj: 'srednie' }];

describe('równowaga przekroju', () => {
  it('200 losowych przekrojów zarysowanych: siły i momenty zgadzają się z całkowaniem włóknami', () => {
    const r = losowe(20261230);
    for (let i = 0; i < 200; i++) {
      const model = zbudujModel(losowyProjekt(r));
      const sekcja = model.sekcje[0]!;
      const prawo = PRAWA[i % PRAWA.length]!;
      const znak = r.wybierz([1, -1]);
      const nosnosc = krzywaMK(model, sekcja, znak > 0 ? 'dol' : 'gora', prawo.rodzaj === 'srednie' ? 'srednie' : 'obliczeniowe').Mu;
      const M = znak * nosnosc * r.miedzy(0.1, 0.999);
      const stan = stanPrzekroju(model, sekcja, M, prawo, true);
      const suma = calkaWlokien(model, stan, prawo);
      const opis = `przekrój ${i}, ${prawo.rodzaj}, M = ${M.toFixed(1)}`;
      expect(stan.M, opis).toBeCloseTo(M, 6);
      expect(Math.abs(suma.N) / suma.sciskanie, `${opis}, siła`).toBeLessThan(1e-6);
      expect(Math.abs(suma.M / M - 1), `${opis}, moment`).toBeLessThan(1e-6);
    }
  });

  it('siły w prętach równoważą beton, a ich para daje moment', () => {
    const model = zbudujModel(nowyProjekt());
    for (const prawo of PRAWA) {
      for (const M of [150, -45]) {
        const s = stanPrzekroju(model, model.sekcje[0]!, M, prawo);
        const rozciaganie = s.prety.reduce((a, p) => a + Math.max(0, p.sila), 0);
        expect(s.prety.reduce((a, p) => a + p.sila, 0)).toBeCloseTo(s.silaBetonu, 6);
        expect((rozciaganie * s.ramie) / 1000).toBeCloseTo(Math.abs(M), 6);
      }
    }
  });

  it('bryła naprężeń przy zniszczeniu ma wypełnienie 0,810 i środek w 0,416x (beton do C50/60)', () => {
    const p = nowyProjekt();
    p.zbrojenie.prety = [p.zbrojenie.prety[0]!];
    const model = zbudujModel(p);
    const s = stanPrzekroju(model, model.sekcje[0]!, 1000, { rodzaj: 'obliczeniowe' });
    const x = 500 - s.yOsi!;
    expect(s.beton.at(-1)!.epsilon).toBeCloseTo(-3.5, 6);
    expect((s.silaBetonu * 1000) / (300 * x * (30 / 1.4))).toBeCloseTo(17 / 21, 6);
    expect((500 - s.yBetonu) / x).toBeCloseTo(99 / 238, 6);
  });

  it('ponad nośnością oddaje ostatni stan, który przekrój przenosi', () => {
    const model = zbudujModel(nowyProjekt());
    const s = stanPrzekroju(model, model.sekcje[0]!, 1000, { rodzaj: 'obliczeniowe' });
    expect(s.M).toBeLessThan(300);
    expect(s.M).toBeCloseTo(krzywaMK(model, model.sekcje[0]!, 'dol', 'obliczeniowe').Mu, 6);
    expect(s.prety[0]!.stan).toBe('uplastyczniony');
  });

  it('odwrócony przekrój pod odwróconym momentem pracuje tak samo', () => {
    const p = nowyProjekt();
    p.przekroj = { ksztalt: 'teowy', bw: 250, h: 500, bf: 900, hf: 100, polka: 'gora' };
    const q = structuredClone(p);
    q.przekroj = { ...p.przekroj, polka: 'dol' };
    q.zbrojenie.prety.forEach((g) => { g.polozenie = g.polozenie === 'dol' ? 'gora' : 'dol'; });
    const [a, b] = [zbudujModel(p), zbudujModel(q)];
    for (const prawo of PRAWA) {
      const s = stanPrzekroju(a, a.sekcje[0]!, 120, prawo);
      const t = stanPrzekroju(b, b.sekcje[0]!, -120, prawo);
      expect(t.krzywizna).toBeCloseTo(-s.krzywizna, 9);
      expect(t.yOsi).toBeCloseTo(500 - s.yOsi!, 6);
      expect(t.prety[0]!.sigma).toBeCloseTo(s.prety[0]!.sigma, 6);
    }
  });

  it('przed zarysowaniem naprężenia są liniowe, a beton pracuje też na rozciąganie', () => {
    const model = zbudujModel(nowyProjekt());
    const s = stanPrzekroju(model, model.sekcje[0]!, 30, { rodzaj: 'liniowe', alfaE: 1 });
    // Przy αe = 1 pręty nie zmieniają przekroju: σ = M / (b·h²/6).
    expect(s.zarysowany).toBe(false);
    expect(s.beton[0]!.sigma).toBeCloseTo(30e6 / (300 * 500 ** 2 / 6), 6);
    expect(s.beton.at(-1)!.sigma).toBeCloseTo(-30e6 / (300 * 500 ** 2 / 6), 6);
  });
});
