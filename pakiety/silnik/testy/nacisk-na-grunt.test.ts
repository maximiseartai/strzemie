import { describe, expect, it } from 'vitest';
import { dociskPodstawy, krokiNacisku, naciskFundamentu, naciskW, najwezszaPodstawa, odporGruntu, silyZNaprezen, type FundamentZBryl, type ObrysyPodstawy, type PunktRzutu } from '../src/index.ts';
import { losowe } from './pomoc.ts';

const punkty = (...p: readonly (readonly [number, number])[]): PunktRzutu[] => p.map(([L, B]) => ({ L, B }));

const TEOWNIK = [punkty([-0.2, 0], [0.2, 0], [0.2, 0.8], [0.7, 0.8], [0.7, 1.1], [-0.7, 1.1], [-0.7, 0.8], [-0.2, 0.8])];

const RAMKA = [punkty([-1, -0.8], [1, -0.8], [1, 0.8], [-1, 0.8]), punkty([-0.7, -0.5], [-0.7, 0.5], [0.7, 0.5], [0.7, -0.5])];

const KSZTALTY: readonly (readonly [string, ObrysyPodstawy, (q: PunktRzutu) => boolean])[] = [
  ['teownik', TEOWNIK, ({ L, B }) => (B < 0.8 ? Math.abs(L) < 0.2 : Math.abs(L) < 0.7)],
  ['ramka', RAMKA, ({ L, B }) => Math.abs(L) > 0.7 || Math.abs(B) > 0.5],
];

const NA_BOKU = 400;

function sumaPoSiatce(obrysy: ObrysyPodstawy, wSrodku: (q: PunktRzutu) => boolean, sigma: (q: PunktRzutu) => number) {
  const [L, B] = [obrysy.flat().map((q) => q.L), obrysy.flat().map((q) => q.B)];
  const [l0, b0] = [Math.min(...L), Math.min(...B)];
  const [dl, db] = [(Math.max(...L) - l0) / NA_BOKU, (Math.max(...B) - b0) / NA_BOKU];
  let [R, ML, MB] = [0, 0, 0];

  for (let i = 0; i < NA_BOKU; i++) {
    for (let j = 0; j < NA_BOKU; j++) {
      const q = { L: l0 + (i + 0.5) * dl, B: b0 + (j + 0.5) * db };
      const p = wSrodku(q) ? Math.max(0, sigma(q)) * dl * db : 0;
      R += p;
      ML += p * q.L;
      MB += p * q.B;
    }
  }

  return { R, L: ML / R, B: MB / R };
}

describe('podstawa o dowolnym kształcie, która nie przenosi rozciągania', () => {
  it.each(KSZTALTY)('%s: suma po siatce daje tę samą siłę w tym samym miejscu', (_nazwa, obrysy, wSrodku) => {
    for (const e of [{ L: 0.05, B: 0.62 }, { L: 0.3, B: 0.7 }, { L: -0.3, B: 0.65 }, { L: 0.1, B: 0.2 }]) {
      const w = dociskPodstawy(obrysy, 1000, e)!;
      const siatka = sumaPoSiatce(obrysy, wSrodku, (q) => naciskW(w.plaszczyzna, q));

      expect(siatka.R / 1000).toBeCloseTo(1, 2);
      expect(siatka.L).toBeCloseTo(e.L, 2);
      expect(siatka.B).toBeCloseTo(e.B, 2);
    }
  });

  it('prostokąt podzielony na dwie części daje to samo co jeden', () => {
    const { miedzy: r } = losowe(41);

    for (let i = 0; i < 200; i++) {
      const [L, B, podzial] = [r(1, 4), r(1, 4), r(-0.4, 0.4)];
      const e = { L: r(-0.45, 0.45) * L, B: r(-0.45, 0.45) * B };
      const czesci = [punkty([-L / 2, -B / 2], [podzial * L, -B / 2], [podzial * L, B / 2], [-L / 2, B / 2]), punkty([podzial * L, -B / 2], [L / 2, -B / 2], [L / 2, B / 2], [podzial * L, B / 2])];
      const [razem, osobno] = [odporGruntu({ L, B }, 500, e)!, dociskPodstawy(czesci, 500, e)!];

      expect(osobno.udzial).toBeCloseTo(razem.udzial, 8);
      expect(osobno.plaszczyzna.p0 / razem.plaszczyzna.p0).toBeCloseTo(1, 7);
    }
  });

  it('przesunięcie podstawy razem z siłą nie zmienia nacisku', () => {
    const [bok, wzdluz] = [3.4, -7.1];
    const przesunieta = TEOWNIK.map((o) => o.map((q) => ({ L: q.L + bok, B: q.B + wzdluz })));
    const [tu, tam] = [dociskPodstawy(TEOWNIK, 800, { L: 0.3, B: 0.9 })!, dociskPodstawy(przesunieta, 800, { L: 0.3 + bok, B: 0.9 + wzdluz })!];

    TEOWNIK.flat().forEach((q, i) => expect(naciskW(tam.plaszczyzna, przesunieta.flat()[i]!)).toBeCloseTo(naciskW(tu.plaszczyzna, q), 6));
  });

  it('siła we wklęsłym narożu, ale wewnątrz otoczki, ma równowagę, a poza otoczką nie', () => {
    expect(dociskPodstawy(TEOWNIK, 100, { L: 0.3, B: 0.6 })).not.toBeNull();
    expect(dociskPodstawy(TEOWNIK, 100, { L: 0.6, B: 0.2 })).toBeNull();
    expect(dociskPodstawy(TEOWNIK, 0, { L: 0, B: 0.8 })).toBeNull();
  });
});

const sciana = (r: Partial<FundamentZBryl> = {}): FundamentZBryl => ({
  podstawa: { L: 1.8, B: 1 }, grubosc: 0.5, ciezarKNm3: 25,
  bryly: [{ id: 'a', szerokosc: 0.4, wysokosc: 2, dlugosc: null, srodek: { L: 0.7, B: 0 } }],
  sily: [], ...r,
});

describe('fundament złożony z brył', () => {
  it('poza rdzeniem nacisk jest trójkątem 2N/(3cl), a w rdzeniu trapezem N/A ± M/W', () => {
    const [plyta, mur] = [25 * 1.8 * 0.5, 25 * 0.4 * 2];
    const poza = naciskFundamentu(sciana());
    const e = (mur * 0.7) / (plyta + mur);
    const c = 0.9 - e;

    expect(poza.e.L).toBeCloseTo(e, 12);
    expect(poza.wRdzeniu).toBe(false);
    expect(poza.odpor!.max).toBeCloseTo((2 * (plyta + mur)) / (3 * c), 8);
    expect(poza.odpor!.udzial * 1.8).toBeCloseTo(3 * c, 8);

    const wSrodku = naciskFundamentu(sciana({ bryly: [{ id: 'a', szerokosc: 0.4, wysokosc: 2, dlugosc: null, srodek: { L: 0.2, B: 0 } }], sily: [{ id: 's', pionowaKN: 30, poziomaKN: { L: -2, B: 0 }, gdzie: { L: 0.2, B: 0 }, wysokosc: 2.5 }] }));
    const [N, M] = [plyta + mur + 30, mur * 0.2 + 30 * 0.2 - 2 * 2.5];

    expect(wSrodku.wRdzeniu).toBe(true);
    expect(wSrodku.odpor!.max).toBeCloseTo(N / 1.8 + (6 * Math.abs(M)) / 1.8 ** 2, 8);
    expect(wSrodku.odpor!.min).toBeCloseTo(N / 1.8 - (6 * Math.abs(M)) / 1.8 ** 2, 8);
  });

  it('kroki kończą się tym samym naciskiem, także na ukos', () => {
    for (const poziomaKN of [{ L: 0, B: 0 }, { L: 6, B: 0 }, { L: 6, B: 9 }]) {
      const f = sciana({ podstawa: { L: 1.8, B: 1.6 }, sily: [{ id: 's', pionowaKN: 0, poziomaKN, gdzie: { L: 0, B: 0 }, wysokosc: 1 }] });
      const w = naciskFundamentu(f);

      expect(krokiNacisku(f, w).find((k) => k.symbol === String.raw`\sigma_{max}`)!.wynik).toBe(w.odpor!.max);
    }
  });

  it('najwęższa podstawa stawia siłę dokładnie na brzegu rdzenia', () => {
    const { miedzy: r } = losowe(5);

    for (let i = 0; i < 100; i++) {
      const f = sciana({ podstawa: { L: 1, B: r(2, 4) }, grubosc: r(0, 1), bryly: [{ id: 'a', szerokosc: 0.5, wysokosc: r(2, 4), dlugosc: 0.6, srodek: { L: 0, B: 0 } }], sily: [{ id: 's', pionowaKN: r(20, 60), poziomaKN: { L: r(1, 6), B: r(0, 2) }, gdzie: { L: 0, B: 0 }, wysokosc: r(1, 4) }] });
      const szerokosc = najwezszaPodstawa(f)?.szerokosc ?? Number.NaN;
      const w = naciskFundamentu({ ...f, podstawa: { L: szerokosc, B: f.podstawa.B } });

      expect(Math.abs(w.e.L) / szerokosc + Math.abs(w.e.B) / f.podstawa.B).toBeCloseTo(1 / 6, 10);
      expect(w.odpor!.min / w.odpor!.max).toBeCloseTo(0, 9);
    }
  });

  it('gdy samo zginanie w poprzek wychodzi z rdzenia, żadna szerokość nie wystarczy', () => {
    const f = sciana({ grubosc: 0, sily: [{ id: 's', pionowaKN: 0, poziomaKN: { L: 1, B: 9 }, gdzie: { L: 0, B: 0 }, wysokosc: 2 }] });

    expect(najwezszaPodstawa(f)).toBeNull();
  });

  it('siły z nacisków na krawędziach wracają do tych samych nacisków', () => {
    const [podstawa, naciski] = [{ L: 2.4, B: 0.8 }, { leweKPa: 80, praweKPa: 40 }];
    const { N, M, e } = silyZNaprezen(podstawa, naciski);

    expect([N, M]).toEqual([expect.closeTo(60 * 2.4 * 0.8, 10), expect.closeTo((-20 * 0.8 * 2.4 ** 2) / 6, 10)]);
    expect(odporGruntu(podstawa, N, { L: e, B: 0 })!.max).toBeCloseTo(80, 8);
    expect(odporGruntu(podstawa, N, { L: e, B: 0 })!.min).toBeCloseTo(40, 8);
  });
});
