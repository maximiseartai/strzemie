import { describe, expect, it } from 'vitest';
import {
  charakterystyki, geometriaPrzekroju, przekrojSprezysty, punktSily, rdzenPrzekroju, silaBezRozciagania, sladPrzekroju, stanOdSily, strefaSciskana, wRdzeniu,
  type Krok, type PrzekrojSprezysty, type Przekroj, type Punkt,
} from '../src/index.ts';
import { fazaI } from '../src/sgu/odpowiedz.ts';
import { losowe, przekrojTestowy } from './przekroj-testowy.ts';

const beton = (p: Przekroj): PrzekrojSprezysty => przekrojSprezysty(geometriaPrzekroju(p));
/** Wierzchołki względem środka ciężkości, [w prawo na rysunku, w górę]. */
const odSrodka = (p: PrzekrojSprezysty): [number, number][] => rdzenPrzekroju(p).map((q) => [p.zc - q.z, q.y - p.yc]);

/** Każda oczekiwana para ma odpowiednik wśród policzonych i liczba wierzchołków jest ta sama. */
function zgodne(policzone: readonly (readonly [number, number])[], oczekiwane: readonly (readonly [number, number])[], tolerancja: number): void {
  expect(policzone).toHaveLength(oczekiwane.length);
  for (const [y, z] of oczekiwane) {
    expect(Math.min(...policzone.map(([a, b]) => Math.hypot(a - y, b - z))), `(${y}; ${z}) wśród ${JSON.stringify(policzone)}`).toBeLessThanOrEqual(tolerancja);
  }
}

/** Przekrój z samych wierzchołków, wzorami na wielokąt. Do kształtów, których nie ma w schemacie. */
function zWielokata(punkty: readonly Punkt[]): PrzekrojSprezysty {
  let [A, Sy, Sz, I, Ibok, D] = [0, 0, 0, 0, 0, 0];
  punkty.forEach((a, i) => {
    const b = punkty[(i + 1) % punkty.length]!;
    const c = a.z * b.y - b.z * a.y;
    A += c / 2;
    Sy += (c * (a.y + b.y)) / 6;
    Sz += (c * (a.z + b.z)) / 6;
    I += (c * (a.y ** 2 + a.y * b.y + b.y ** 2)) / 12;
    Ibok += (c * (a.z ** 2 + a.z * b.z + b.z ** 2)) / 12;
    D += (c * (a.z * b.y + 2 * a.z * a.y + 2 * b.z * b.y + b.z * a.y)) / 24;
  });
  const [yc, zc] = [Sy / A, Sz / A];
  return przekrojSprezysty({ A, yc, zc, I: I - A * yc * yc, Ibok: Ibok - A * zc * zc, D: D - A * yc * zc, obrys: punkty });
}

describe('rdzeń przekroju ze źródeł', () => {
  it('prostokąt: romb o wierzchołkach w b/6 i h/6', () => {
    zgodne(odSrodka(beton({ ksztalt: 'prostokat', b: 300, h: 600 })), [[50, 0], [-50, 0], [0, 100], [0, -100]], 1e-9);
  });

  it('koło: koło o promieniu d/8', () => {
    const d = 400;
    const kolo = Array.from({ length: 720 }, (_, i) => ({ y: 200 + (d / 2) * Math.sin((i * Math.PI) / 360), z: (d / 2) * Math.cos((i * Math.PI) / 360) }));
    for (const [y, z] of odSrodka(zWielokata(kolo))) expect(Math.hypot(y, z)).toBeCloseTo(d / 8, 2);
  });

  it('teownik ze skryptu Politechniki Gdańskiej (R. Jankowski i in., Podstawy programowania w języku Matlab, 2002, przykład 3)', () => {
    const p = beton({ ksztalt: 'teowy', bw: 50, h: 160, bf: 150, hf: 40, polka: 'gora' });
    expect([p.A, 160 - p.yc, p.I, p.Ibok].map((v) => Math.round(v))).toEqual([12_000, 60, 27_200_000, 12_500_000]);
    zgodne(odSrodka(p), [[0, -37.778], [13.889, 0], [-13.889, 0], [15.625, 14.167], [-15.625, 14.167], [0, 22.667]], 0.001);
  });

  it('teownik odwrócony ze strony Edupanda (rdzeń przekroju, przykład 1)', () => {
    const p = beton({ ksztalt: 'teowy', bw: 120, h: 360, bf: 240, hf: 120, polka: 'dol' });
    expect([p.yc, p.I / 1e4, p.Ibok / 1e4]).toEqual([150, 63_936, 17_280]);
    zgodne(odSrodka(p), [[0, 74], [0, -52.857], [25, 0], [-25, 0], [26.667, -24.667], [-26.667, -24.667]], 0.001);
  });

  // Autorzy zaokrąglili środek ciężkości do pełnych milimetrów (108 zamiast 108,8), stąd tolerancja 0,5 mm.
  it('kątownik z TU Delft (Hartsuijker, Welleman, Non-symmetrical and inhomogeneous cross sections, przykład 5)', () => {
    const p = beton({ ksztalt: 'katowy', bw: 80, h: 400, bf: 200, hf: 280, polka: 'dol', strona: 'lewa', usztywniony: false });
    // W źródle y idzie w lewo, a z w dół.
    const zrodlo = [[-6.5, 46.5], [8.9, -63.6], [-36.6, 16.3], [31.2, -13.9], [8.6, 42.2]] as const;
    zgodne(odSrodka(p), zrodlo.map(([y, z]) => [-y, -z] as const), 0.5);
  });

  it('trapez prostokątny z Politechniki Krakowskiej, z obróconymi osiami głównymi (A. Bodnar, Wytrzymałość materiałów, przykład 14.5.10)', () => {
    // Współrzędne w 0,1 mm, więc 0,12 m to 1200. Pierwsza współrzędna źródła to nasze z, druga y.
    const p = zWielokata([{ y: 0, z: 0 }, { y: 0, z: 180 }, { y: 120, z: 60 }, { y: 120, z: 0 }]);
    const c = charakterystyki(p);
    expect([p.zc, p.yc]).toEqual([expect.closeTo(65, 9), expect.closeTo(50, 9)]);
    expect([p.I / 1e4, p.Ibok / 1e4, p.D / 1e4, c.I1 / 1e4, c.I2 / 1e4]).toEqual([1584, 2556, -792, 2999.23, 1140.77].map((v) => expect.closeTo(v, 1)));
    // Źródło podaje wierzchołki w osiach głównych, więc wracamy do osi poziomej i pionowej tą samą macierzą.
    const [cos, sin] = [0.8726, 0.4884];
    const zrodlo = [[-20.355, 13.831], [-12.311, -16.591], [14.531, -9.88], [27.962, 5.95]].map(([y, z]) => [cos * y! + sin * z!, -sin * y! + cos * z!] as const);
    zgodne(rdzenPrzekroju(p).map((q) => [q.z - p.zc, q.y - p.yc] as const), zrodlo, 0.03);
  });
});

const r = losowe(20261230);
const PRZEKROJE: Przekroj[] = Array.from({ length: 140 }, (_, i): Przekroj => {
  const [bw, h] = [r.calkowita(120, 500), r.calkowita(300, 1200)];
  const hf = r.calkowita(60, h * 0.4);
  const bf = bw + r.calkowita(50, 1200);
  switch (i % 7) {
    case 0: return { ksztalt: 'prostokat', b: bw, h };
    case 1: return { ksztalt: 'teowy', bw, h, bf, hf, polka: 'gora' };
    case 2: return { ksztalt: 'teowy', bw, h, bf, hf, polka: 'dol' };
    case 3: return { ksztalt: 'dwuteowy', h, bw, bg: bf, hg: hf * 0.6, bd: bw + r.calkowita(0, 400), hd: hf * 0.7, skosG: r.wybierz([0, 0.1 * h]), skosD: r.wybierz([0, 0.1 * h]) };
    case 4: return { ksztalt: 'skrzynkowy', b: bf + 200, h, tw: r.calkowita(60, 120), tg: h * 0.15, td: h * 0.12, wspornik: r.wybierz([0, 300]) };
    case 5: return { ksztalt: 'katowy', bw, h, bf, hf, polka: r.wybierz(['gora', 'dol'] as const), strona: r.wybierz(['lewa', 'prawa'] as const), usztywniony: false };
    default: return { ksztalt: 'trapezowy', bg: bw, bd: r.calkowita(120, 500), h };
  }
});
const naOdcinku = (a: Punkt, b: Punkt, t: number): Punkt => ({ y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t });

describe('po co jest rdzeń', () => {
  it.each(['sam beton', 'przekrój sprowadzony'])('siła w rdzeniu nigdzie nie rozciąga, a tuż za brzegiem już tak: %s', (jaki) => {
    for (const przekroj of PRZEKROJE) {
      const g = geometriaPrzekroju(przekroj);
      const prety = [{ y: 40, z: 0, As: 3000 }, { y: g.h - 40, z: 30, As: 900 }];
      const p = jaki === 'sam beton' ? przekrojSprezysty(g) : przekrojSprezysty(g, { prety, alfaE: 7 });
      const rdzen = rdzenPrzekroju(p);
      const srodek = { y: p.yc, z: p.zc };
      const P = -1e6;
      // Porównujemy z naprężeniem średnim, bo tylko wobec niego widać błąd zaokrągleń.
      const najwieksze = (punkt: Punkt) => {
        const s = stanOdSily(p, P, punkt);
        return Math.max(...g.obrys.map((q) => s.sigma(q))) / (-P / p.A);
      };
      rdzen.forEach((a, i) => {
        const naBrzegu = naOdcinku(a, rdzen[(i + 1) % rdzen.length]!, r.miedzy(0, 1));
        expect(najwieksze(naBrzegu)).toBeCloseTo(0, 9);
        expect(najwieksze(naOdcinku(srodek, naBrzegu, r.miedzy(0, 0.999)))).toBeLessThan(0);
        expect(najwieksze(naOdcinku(srodek, naBrzegu, 1.001))).toBeGreaterThan(5e-4);
        expect(wRdzeniu(p, naOdcinku(srodek, naBrzegu, 0.999))).toBe(true);
        expect(wRdzeniu(p, naOdcinku(srodek, naBrzegu, 1.001))).toBe(false);
      });
    }
  });

  it('obraca się razem z przekrojem', () => {
    const obroc = (q: Punkt, kat: number): Punkt => ({ y: q.y * Math.cos(kat) + q.z * Math.sin(kat), z: q.z * Math.cos(kat) - q.y * Math.sin(kat) });
    for (const przekroj of PRZEKROJE.filter((p) => p.ksztalt !== 'skrzynkowy')) {
      const { obrys } = geometriaPrzekroju(przekroj);
      const kat = r.miedzy(0, 2 * Math.PI);
      const [prosty, obrocony] = [zWielokata(obrys), zWielokata(obrys.map((q) => obroc(q, kat)))];
      const zrodlo = rdzenPrzekroju(prosty).map((q) => obroc(q, kat));
      zgodne(rdzenPrzekroju(obrocony).map((q) => [q.z, q.y] as const), zrodlo.map((q) => [q.z, q.y] as const), 1e-6);
      const [a, b] = [charakterystyki(prosty), charakterystyki(obrocony)];
      expect([b.I1 / a.I1, b.I2 / a.I2]).toEqual([expect.closeTo(1, 9), expect.closeTo(1, 9)]);
    }
  });

  it('oś obojętna leży tam, gdzie naprężenie jest zerem, i ma podany kąt', () => {
    for (const przekroj of PRZEKROJE) {
      const p = beton(przekroj);
      const s = stanOdSily(p, -1e6, { y: p.yc + r.miedzy(-300, 300), z: p.zc + r.miedzy(-300, 300) });
      const { punkt, kat } = s.os!;
      const dalej = { y: punkt.y + 200 * Math.sin((kat * Math.PI) / 180), z: punkt.z + 200 * Math.cos((kat * Math.PI) / 180) };
      expect([s.sigma(punkt), s.sigma(dalej)]).toEqual([expect.closeTo(0, 9), expect.closeTo(0, 9)]);
      expect(Math.abs(kat)).toBeLessThanOrEqual(90);
    }
    const p = beton(PRZEKROJE[0]!);
    expect(stanOdSily(p, -1e6, { y: p.yc, z: p.zc }).os).toBeNull();
  });

  it('moment z siłą to siła na mimośrodzie: dodatni moment i ściskanie przenoszą ją w górę', () => {
    const p = beton({ ksztalt: 'prostokat', b: 300, h: 600 });
    // e = 120 kNm / 1000 kN = 120 mm, więcej niż h/6 = 100 mm, więc dół jest rozciągany: -1e6/180000 + 120e6/18e6 = 1,11 MPa.
    const punkt = punktSily(p, { N: -1e6, M: 120e6 })!;
    expect(punkt).toEqual({ y: 420, z: 0 });
    expect(wRdzeniu(p, punkt)).toBe(false);
    expect(stanOdSily(p, -1e6, punkt).sigma({ y: 0, z: 0 })).toBeCloseTo(1.111, 3);
    // Bez rozciągania od 120 kNm / 100 mm = 1200 kN.
    expect(silaBezRozciagania(p, 120e6)).toBeCloseTo(1.2e6, 3);
    expect(punktSily(p, { N: 0, M: 120e6 })).toBeNull();
  });

  it('siła, która kasuje rozciąganie od momentów, trafia dokładnie w brzeg rdzenia', () => {
    for (const przekroj of PRZEKROJE) {
      const p = beton(przekroj);
      const [M, Mbok] = [r.miedzy(-300, 300) * 1e6, r.miedzy(-80, 80) * 1e6];
      const N = -silaBezRozciagania(p, M, Mbok);
      expect(stanOdSily(p, N, punktSily(p, { N, M, Mbok })!).max / (-N / p.A)).toBeCloseTo(0, 9);
    }
  });
});

describe('charakterystyki', () => {
  it('kątownik z Umwelt-Campus Birkenfeld (Festigkeitslehre, Flächenmomente): 25 × 30 × 5 mm', () => {
    const p = beton({ ksztalt: 'katowy', bw: 5, h: 30, bf: 25, hf: 5, polka: 'dol', strona: 'prawa', usztywniony: false });
    expect([p.I, p.Ibok, Math.abs(p.D)]).toEqual([20833, 13020, 9375].map((v) => expect.closeTo(v, -1)));
  });

  it('przekrój sprowadzony ma to samo pole, środek i moment co w sprawdzeniach użytkowalności', () => {
    const { model, sekcja } = przekrojTestowy({ ksztalt: 'teowy', bw: 300, h: 600, bf: 900, hf: 120, polka: 'gora' }, { dol: [{ As: 2000, y: 50, z: 40 }], gora: [{ As: 400, y: 560 }] });
    const wzor = fazaI({ pasma: model.geometria.pasma, prety: sekcja.prety, h: 600 }, 6.5);
    const p = przekrojSprezysty(model.geometria, { prety: sekcja.prety, alfaE: 6.5 });
    expect([p.A / wzor.A, p.yc / wzor.yc, p.I / wzor.I]).toEqual([1, 1, 1].map((v) => expect.closeTo(v, 9)));
  });

  it('każdy krok notki daje wynik, który wychodzi z silnika, i ma skończone liczby', () => {
    for (const przekroj of PRZEKROJE) {
      const g = geometriaPrzekroju(przekroj);
      const kroki = sladPrzekroju(g);
      const wynik = (symbol: string) => kroki.find((k) => k.symbol === symbol)!.wynik;
      expect([wynik('A') * 1e2 / g.A, wynik('I_y') * 1e4 / g.I, wynik('I_z') * 1e4 / g.Ibok]).toEqual([1, 1, 1].map((v) => expect.closeTo(v, 9)));
      expect(kroki.filter((k) => !Number.isFinite(k.wynik) || /NaN|undefined|Infinity/.test(k.podstawienie + k.opis + k.wzor))).toEqual([]);
    }
  });
});

describe('strefa ściskana metodą uproszczoną', () => {
  it('teownik z zadania Politechniki Gdańskiej (P. Janikowska, Zadanie z konstrukcji betonowych): zbrojenie graniczne', () => {
    // b_eff = 400, b_w = 200, h_f = 150, h = 500, d = 450 mm, C25/30, γ_C = 1,5. A_s,lim = 28,53 cm², M_Rd = 438,41 kNm.
    const { model, sekcja } = przekrojTestowy({ ksztalt: 'teowy', bw: 200, h: 500, bf: 400, hf: 150, polka: 'gora' }, { dol: [{ As: 2853, y: 50 }], parametry: { gammaC: 1.8 } });
    // Przekrój testowy ma beton C30/37, a 30 / 1,8 daje to samo f_cd co 25 / 1,5.
    const s = strefaSciskana(model, sekcja, 'dol')!;
    expect(s.xiEffLim).toBeCloseTo(0.493, 3);
    expect(s.xiEff).toBeCloseTo(0.493, 2);
    expect(s.zetaEff).toBeCloseTo(438.41e6 / (2853 * 434.78 * 450), 3);
  });

  it('prostokąt pojedynczo zbrojony spełnia wzory z zajęć: ξ = A_s·f_yd / (b·d·f_cd) i ζ = 1 - 0,5·ξ', () => {
    const { model, sekcja } = przekrojTestowy({ ksztalt: 'prostokat', b: 300, h: 500 }, { dol: [{ As: 1200, y: 50 }] });
    const slad: Krok[] = [];
    const s = strefaSciskana(model, sekcja, 'dol', slad)!;
    const xi = (1200 * (500 / 1.15)) / (300 * 450 * (30 / 1.4));
    expect(s.xiEff).toBeCloseTo(xi, 6);
    expect(s.zetaEff).toBeCloseTo(1 - 0.5 * xi, 6);
    expect(s.ro).toBeCloseTo(1200 / (300 * 450), 9);
    expect(slad.map((k) => k.symbol)).toEqual([String.raw`\rho_l`, 'x_{eff}', String.raw`\xi_{eff}`, String.raw`\xi_{eff,lim}`, String.raw`\zeta_{eff}`]);
  });

  it('bez prętów rozciąganych nie ma ani d, ani ξ', () => {
    const { model, sekcja } = przekrojTestowy({ ksztalt: 'prostokat', b: 300, h: 500 }, { gora: [{ As: 1200, y: 450 }] });
    expect(strefaSciskana(model, sekcja, 'dol')).toBeNull();
  });
});
