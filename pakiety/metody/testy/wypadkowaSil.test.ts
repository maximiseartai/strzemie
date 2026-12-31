import { wymagane } from '@strzemie/silnik/wspolne';
import { describe, expect, it } from 'vitest';
import { losowe } from '../../silnik/testy/pomoc.ts';
import { bladWzglednyProcent, wypadkowaSil, wykreslnie, type PunktM, type SilaWPunkcie, type Wykreslnie } from '../src/index.ts';

const POCZATEK: PunktM = { xM: 0, yM: 0 };

const sila = (...[xM, yM, PkN, katStopnie]: readonly [xM: number, yM: number, PkN: number, katStopnie: number]): SilaWPunkcie => ({ xM, yM, PkN, katStopnie });

const rysunek = (uklad: readonly SilaWPunkcie[]): Wykreslnie => wymagane(wykreslnie(uklad), 'wielobok sił');

const losowyUklad = (r: ReturnType<typeof losowe>): SilaWPunkcie[] => Array.from({ length: Math.floor(r.miedzy(2, 7)) }, () => sila(r.miedzy(-5, 5), r.miedzy(-5, 5), r.miedzy(0.5, 20), r.miedzy(-180, 180)));

describe('wypadkowa z rzutów i momentów', () => {
  it('dwie prostopadłe siły 3 i 4 kN w jednym punkcie: 5 kN, a moment to 5 kN razy ramię', () => {
    const w = wypadkowaSil([sila(2, 0, 3, 0), sila(2, 0, 4, 90)], POCZATEK);

    expect(w).toMatchObject({ rodzaj: 'sila', WkN: 5, razem: { poziomoKN: 3, pionowoKN: 4, momentKNm: -8 }, ramieM: 1.6 });
    expect(w.katStopnie).toBeCloseTo((Math.atan2(4, 3) * 180) / Math.PI, 9);
  });

  it('siły równoległe: wypadkowa stoi w ΣPx/ΣP', () => {
    const w = wypadkowaSil([sila(0, 0, 10, -90), sila(3, 0, 20, -90), sila(5, 0, 30, -90)], POCZATEK);

    expect(w.WkN).toBeCloseTo(60, 9);
    expect(w.najblizejA.xM).toBeCloseTo((3 * 20 + 5 * 30) / 60, 9);
  });

  it('para sił i układ w równowadze mają swoje nazwy, a nie siłę bliską zera', () => {
    expect(wypadkowaSil([sila(0, 0, 7, 30), sila(0, 2, 7, 210)], POCZATEK)).toMatchObject({ rodzaj: 'para', WkN: 0 });
    expect(wypadkowaSil([sila(0, 0, 7, 30), sila(0, 0, 7, 150), sila(0, 0, 7, 270)], POCZATEK)).toMatchObject({ rodzaj: 'rownowaga', WkN: 0 });
  });

  it('losowe układy: wypadkowa postawiona na swojej prostej ma względem trzech dowolnych punktów taki sam moment jak cały układ', () => {
    const r = losowe(41);

    for (let i = 0; i < 200; i++) {
      const uklad = losowyUklad(r);
      const w = wypadkowaSil(uklad, sila(r.miedzy(-5, 5), r.miedzy(-5, 5), 0, 0));
      const [Wx, Wy] = [uklad.reduce((s, q) => s + q.PkN * Math.cos((q.katStopnie * Math.PI) / 180), 0), uklad.reduce((s, q) => s + q.PkN * Math.sin((q.katStopnie * Math.PI) / 180), 0)];

      for (const [x, y] of [[0, 0], [7, -2], [-3, 4]] as const) {
        const zSil = uklad.reduce((s, q) => s + (q.xM - x) * q.PkN * Math.sin((q.katStopnie * Math.PI) / 180) - (q.yM - y) * q.PkN * Math.cos((q.katStopnie * Math.PI) / 180), 0);

        expect((w.najblizejA.xM - x) * Wy - (w.najblizejA.yM - y) * Wx).toBeCloseTo(zSil, 7);
      }
    }
  });
});

describe('sposób wykreślny', () => {
  it('losowe układy: skrajne boki wieloboku sznurowego przecinają się na tej samej prostej, którą daje rachunek', () => {
    const r = losowe(42);

    for (let i = 0; i < 200; i++) {
      const uklad = losowyUklad(r);
      const [w, g] = [wypadkowaSil(uklad, POCZATEK), rysunek(uklad)];
      const przeciecie = wymagane(g.naWypadkowej, 'przecięcie skrajnych boków');

      expect(Math.hypot(...g.zamykajacy)).toBeCloseTo(w.WkN, 9);

      const odProstej = ((przeciecie.xM - w.najblizejA.xM) * w.razem.pionowoKN - (przeciecie.yM - w.najblizejA.yM) * w.razem.poziomoKN) / w.WkN;

      expect(Math.abs(odProstej)).toBeLessThan(1e-6);
    }
  });

  it('każdy bok sznura jest równoległy do swojego promienia i załamuje się na linii siły', () => {
    const uklad = [sila(0, 3, 6, -40), sila(2, 4, 5, -90), sila(4, 3, 4, 200)];
    const g = rysunek(uklad);

    expect(g.sznur).toHaveLength(4);

    for (const [i, bok] of g.sznur.entries()) {
      const [x, y] = wymagane(g.wielobokSil[i], 'wierzchołek');

      expect(bok.kierunek).toEqual([x - g.biegun[0], y - g.biegun[1]]);

      if (!bok.do) continue;
      const s = wymagane(uklad[i], 'siła');
      const kat = (s.katStopnie * Math.PI) / 180;

      expect((bok.do.xM - s.xM) * Math.sin(kat) - (bok.do.yM - s.yM) * Math.cos(kat)).toBeCloseTo(0, 9);
      expect((bok.do.xM - bok.od.xM) * bok.kierunek[1] - (bok.do.yM - bok.od.yM) * bok.kierunek[0]).toBeCloseTo(0, 9);
    }
  });

  it('para sił zamyka wielobok sił, a skrajne boki sznura są równoległe', () => {
    const g = rysunek([sila(0, 0, 7, 30), sila(0, 2, 7, 210)]);

    expect(Math.hypot(...g.zamykajacy)).toBeCloseTo(0, 9);
    expect(g.naWypadkowej).toBeNull();
  });
});

it('błąd odczytu z rysunku liczy się względem rachunku', () => {
  expect(bladWzglednyProcent(9.8, 10)).toBeCloseTo(2, 9);
  expect(bladWzglednyProcent(1, 0)).toBeNull();
});
