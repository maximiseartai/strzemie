/** Obciążenie wyjątkowe: osobna kombinacja 6.11b z γC = 1,2 i γS = 1,0 (tablica NA.2), a zwykłe kombinacje bez zmian. */
import { describe, expect, it } from 'vitest';
import { analizuj, ileUniesie, POZAR_PO_WLACZENIU, przekrojW, sladObliczen, type Projekt } from '../src/index.ts';
import { liniowe, policz, swobodna } from './pomoc.ts';

const AS = 400 * Math.PI;
/** Same pręty dolne 4 fi 20 w 300 × 500, d = 457 mm, wykres paraboliczno-prostokątny: siła 17/21, jej położenie 99/238. */
const nosnosc = (gammaC: number, gammaS: number): number => {
  const fyd = 500 / gammaS;
  const x = (AS * fyd) / ((17 / 21) * 300 * (30 / gammaC));
  return (AS * fyd * (457 - (99 / 238) * x)) / 1e6;
};
/** g = 10 kN/m na stałe i uderzenie rozłożone na całą belkę. */
const belka = (uderzenie: number, zmien: (p: Projekt) => void = () => {}) => swobodna(6, [liniowe('g', 'G', 10, 0, 6), liniowe('q', 'A', 8, 0, 6), ...(uderzenie > 0 ? [liniowe('u', 'wyjatkowe', uderzenie, 0, 6)] : [])], (p) => {
  p.zbrojenie.prety = [p.zbrojenie.prety[0]!];
  p.zbrojenie.strzemiona[0]!.rozstaw = 80;
  p.parametry.kombinacja = '6.10';
  zmien(p);
});

describe('duże obciążenie wyjątkowe', () => {
  const w = policz(belka(40));
  // 6.11b: G + A + ψ1·Q, a dla kategorii A ψ1 = 0,5.
  const MEd = ((10 + 40 + 0.5 * 8) * 36) / 8;

  it('zginanie liczy się z kombinacji 6.11b i mniejszych współczynników', () => {
    const s = w.jedno('zginanie');
    expect(s.wartosc).toBeCloseTo(MEd, 6);
    expect(s.granica).toBeCloseTo(nosnosc(1.2, 1), 1);
    expect(s).toMatchObject({ sytuacja: 'wyjatkowa', status: 'blisko' });
    expect(s.opis).toContain('Decyduje obciążenie wyjątkowe.');
    // Na zwykłych współczynnikach ta sama belka wyglądałaby na za słabą.
    expect(MEd).toBeGreaterThan(nosnosc(1.4, 1.15));
  });

  it('wynik mówi, jakie współczynniki przyjęto i skąd', () => {
    const u = w.analiza.uwagi.find((q) => q.pole === 'parametry.gammaC')!;
    expect(u.poziom).toBe('informacja');
    expect(u.tresc).toContain('γC = 1,20 i γS = 1,00 (2.4.2.4, tablica NA.2)');
  });

  it('ślad zaczyna się od tych współczynników i kończy na wyniku z tabeli', () => {
    const wynik = analizuj(belka(40));
    if (!wynik.ok) throw new Error('statyka');
    for (const id of ['zginanie', 'scinanie']) {
      const s = wynik.analiza.sprawdzenia.find((q) => q.id === id)!;
      const slad = sladObliczen(wynik, id);
      expect(slad[0]).toMatchObject({ wynik: 1.2, punkt: '2.4.2.4(1), tabl. NA.2' });
      expect(slad.at(-1)!.wynik).toBeCloseTo(s.wytezenie, 9);
    }
    expect(sladObliczen(wynik, 'docisk').at(-1)!.wynik).toBe(wynik.analiza.sprawdzenia.find((q) => q.id === 'docisk')!.granica);
  });

  it('stan obliczeniowy pokazany na przekroju bierze te same wytrzymałości', () => {
    const wynik = analizuj(belka(40));
    if (!wynik.ok) throw new Error('statyka');
    expect(wynik.analiza.sytuacjaSgn).toBe('wyjatkowa');
    const { prety, beton } = przekrojW(wynik, 'sgn', 3);
    // M = 243 kNm to 93% nośności, więc pręty jeszcze nie płyną, ale mają więcej niż 500/1,15 = 435 MPa.
    expect(prety[0]!.sigma).toBeGreaterThan(436);
    expect(prety[0]!.sigma).toBeLessThanOrEqual(500);
    expect(Math.min(...beton.map((b) => b.sigma))).toBeGreaterThan(-25 - 1e-9);
  });

  it('w każdym miejscu stosunek siły do nośności zgadza się z wytężeniem', () => {
    const { sgnPrzesunieta: { Mmax }, nosnosci: { MRdDol }, wytezenia } = w.analiza;
    Mmax.forEach((M, i) => { if (M > 0) expect(M / MRdDol[i]!).toBeCloseTo(wytezenia.zginanie[i]!, 9); });
  });
});

describe('zwykłe kombinacje zostają przy zwykłych współczynnikach', () => {
  it('gdy wyjątkowe jest małe, wyniki są takie same jak bez niego', () => {
    const [z, bez] = [policz(belka(3)), policz(belka(0))];
    for (const s of bez.analiza.sprawdzenia.filter((q) => q.grupa === 'nosnosc')) expect(z.jedno(s.id), s.id).toEqual(s);
    expect(z.analiza.zapas).toEqual(bez.analiza.zapas);
    expect(z.jedno('zginanie').granica).toBeCloseTo(nosnosc(1.4, 1.15), 1);
  });

  it('przekroczona zwykła kombinacja zostaje przekroczona, choćby wyjątkowa się mieściła', () => {
    const p = belka(5, (q) => { const o = q.obciazenia[1]!; if (o.rodzaj === 'liniowe') o.q1 = o.q2 = 25; });
    // 6.10: (1,35·10 + 1,5·25)·36/8 = 229,5 kNm wobec 220 kNm. 6.11b: (10 + 5 + 0,5·25)·36/8 = 124 kNm.
    expect(policz(p).jedno('zginanie')).toMatchObject({ status: 'przekroczone' });
    expect(policz(p).jedno('zginanie').sytuacja).toBeUndefined();
    expect(policz(p).jedno('zginanie').wartosc).toBeCloseTo(229.5, 6);
  });

  it('współczynnik mniejszy od wyjątkowego, podany przez użytkownika, zostaje', () => {
    const w = policz(belka(40, (q) => { q.parametry.gammaC = 1; q.parametry.gammaS = 1; }));
    expect(w.jedno('zginanie').granica).toBeCloseTo(nosnosc(1, 1), 1);
  });
});

it('ile jeszcze uniesie i analiza wstawionego wyniku mówią to samo', () => {
  const o = ileUniesie(belka(40), { obciazenie: { rodzaj: 'liniowe' }, pochodzenie: { rodzaj: 'stale' }, warunki: 'nosnosc' });
  if (o.rodzaj !== 'uniesie') throw new Error(o.zdanie);
  // O granicy decyduje 6.11b: 10 + 40 + 4 + Δ na nośność z 1,2 i 1,0.
  expect(o.wartosc).toBeCloseTo((8 * nosnosc(1.2, 1)) / 36 - 54, 1);
  const p = belka(40);
  p.obciazenia.push(o.obciazenie);
  expect(policz(p).jedno('zginanie').wytezenie).toBeCloseTo(1, 3);
});

it('uderzenia nie łączy się z pożarem, więc czas do zniszczenia się nie zmienia', () => {
  const zPozarem = (u: number) => policz(belka(u, (p) => { p.pozar = { ...POZAR_PO_WLACZENIU, wymagana: 60 }; })).analiza.pozar!;
  expect(zPozarem(40).sprawdzenia).toEqual(zPozarem(0).sprawdzenia);
});
