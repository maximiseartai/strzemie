/**
 * Skąd różnica. Cudze liczby są z kartki, z publikowanego przykładu z Wrocławia (research/22c, rozdział 4) albo ze sceny z podciągiem (research/23,
 * rozdział 7). Setki losowych belek sprawdza osobno `weryfikacja/porownaj-roznica.ts`.
 */
import { describe, expect, it } from 'vitest';
import { nowyProjekt, przygotujRachunek, rozpoznaj, type CudzaLiczba, type MiejsceWyniku, type Projekt, type WielkoscWyniku } from '../src/index.ts';
import { liniowe, przegubowe } from './pomoc.ts';

const przeslo = (nr = 0): MiejsceWyniku => ({ rodzaj: 'przeslo', nr });
const podpora = (nr: number): MiejsceWyniku => ({ rodzaj: 'podpora', nr });
/** Dokładność z zapisu: „165” to 0,5, a „12.86” to 0,005. */
const wpis = (wielkosc: WielkoscWyniku, miejsce: MiejsceWyniku, tekst: string): CudzaLiczba =>
  ({ wielkosc, miejsce, wartosc: Number(tekst), dokladnosc: 0.5 * 10 ** -(tekst.split('.')[1]?.length ?? 0) });
const pytaj = (p: Projekt, ...liczby: CudzaLiczba[]) => rozpoznaj(przygotujRachunek(p)!, liczby);

/** Belka z tabeli luk w research/23: 6 m, g = 25 i q = 20 kN/m, przekrój 300 × 500, C30/37. */
function belka6m(): Projekt {
  const p = nowyProjekt();
  p.obciazenia = [liniowe('g', 'G', 25, 0, 6), liniowe('q', 'A', 20, 0, 6)];
  return p;
}
const [G, Q] = [25 + 0.3 * 0.5 * 25, 20];
const M = (g: number, q: number) => (g * G + q * Q) * 4.5;
const [M610ab, M610] = [Math.max(M(1.35, 1.05), M(0.85 * 1.35, 1.5)), M(1.35, 1.5)];

describe('jedna belka i powody policzone na kartce', () => {
  it('bez różnicy nie szuka powodu', () => {
    const w = pytaj(belka6m(), wpis('M', przeslo(), M610ab.toFixed(1)));
    expect(w.wlasne[0]).toBeCloseTo(M610ab, 6);
    expect(w).toMatchObject({ wniosek: 'zgodne', dopasowania: [], zapytaj: [] });
  });

  it('6.10 zamiast 6.10a i 6.10b', () => {
    const w = pytaj(belka6m(), wpis('M', przeslo(), M610.toFixed(1)));
    expect(w.dopasowania[0]!.powody).toEqual(['kombinacja']);
    expect(w.dopasowania[0]!.przewidziane[0]).toBeCloseTo(M610, 6);
    // Jedna liczba to za mało na pewność, bo tak samo wygląda źle wpisane obciążenie.
    expect(w.wniosek).toBe('raczej');
    expect(w.zapytaj.length).toBeGreaterThan(0);
  });

  it('dwie siły, które rosną tak samo, dalej są jednym dowodem', () => {
    const w = pytaj(belka6m(), wpis('M', przeslo(), M610.toFixed(1)), wpis('R', podpora(0), ((M610 * 8) / 6 / 2).toFixed(1)));
    expect(w.dopasowania[0]!.powody).toEqual(['kombinacja']);
    expect(w.wniosek).toBe('raczej');
  });

  it('brak ciężaru własnego', () => {
    const bez = Math.max((1.35 * 25 + 1.05 * 20) * 4.5, (0.85 * 1.35 * 25 + 30) * 4.5);
    expect(pytaj(belka6m(), wpis('M', przeslo(), bez.toFixed(1))).dopasowania[0]!.powody).toEqual(['ciezar']);
  });

  it('mm² zamiast cm² i przesunięty przecinek', () => {
    expect(pytaj(belka6m(), wpis('As', przeslo(), '1621')).dopasowania[0]!.powody).toEqual(['jednostka']);
    expect(pytaj(belka6m(), wpis('M', przeslo(), '2834.6')).dopasowania[0]!.powody).toEqual(['dziesiec']);
  });

  it('sama umowa co do znaku', () => {
    const w = pytaj(belka6m(), wpis('M', przeslo(), (-M610ab).toFixed(1)));
    expect(w).toMatchObject({ wniosek: 'jeden', innyZnak: [0] });
    expect(w.dopasowania[0]!.powody).toEqual(['znak']);
  });

  it('niczego nie wmawia, gdy przyczyny nie ma na liście', () => {
    // Moment i reakcja od przęsła dłuższego o 7%.
    const w = pytaj(belka6m(), wpis('M', przeslo(), (M610ab * 1.07 ** 2).toFixed(1)), wpis('R', podpora(0), ((M610ab / 1.5) * 1.07).toFixed(1)));
    expect(['zaden', 'kilka']).toContain(w.wniosek);
    expect(w.inne).toBeGreaterThan(0.5);
  });

  it('wielkość, której belka nie ma, nie psuje reszty', () => {
    const w = pytaj(belka6m(), wpis('M', podpora(0), '-50'), wpis('M', przeslo(), M610.toFixed(1)));
    expect(w.wlasne[0]).toBeNaN();
    expect(w.dopasowania[0]!.powody).toEqual(['kombinacja']);
  });
});

describe('żebro z zajęć we Wrocławiu', () => {
  const p = nowyProjekt();
  const L = 20.25;
  p.belka = { dlugosc: L, podpory: przegubowe([0, 6.625, 13.625, L], { szerokosc: 300 }) };
  p.przekroj = { ksztalt: 'teowy', bw: 250, h: 500, bf: 1770, hf: 100, polka: 'gora' };
  p.materialy.beton = 'C25/30';
  p.ciezarWlasny = false;
  p.zbrojenie.prety = (['dol', 'gora'] as const).map((s) => ({ id: s, polozenie: s, warstwa: 1, liczba: 3, srednica: 20, odX: 0, doX: L }));
  p.obciazenia = [liniowe('g', 'G', 10.76, 0, L), liniowe('q', 'A', 15.89, 0, L)];

  it('liczby wykładowcy tłumaczy ciężar z innym współczynnikiem w każdym przęśle i moment w osi, a nie błąd', () => {
    const w = pytaj(p, wpis('M', przeslo(0), '150.1'), wpis('M', przeslo(1), '108.3'), wpis('M', podpora(1), '-186.2'));
    expect(w.wniosek).toBe('jeden');
    expect(w.dopasowania[0]!).toMatchObject({ powody: ['ciezarPrzeslami', 'nadPodpora'], nazwy: [expect.any(String), 'Moment w osi podpory'] });
    w.dopasowania[0]!.przewidziane.forEach((v, i) => expect(v / [150.1, 108.3, 186.2][i]!).toBeCloseTo(1, 2));
  });

  it('jego moment w licu, 162 kNm, zgadza się z belką zespoloną z podporą szerokości 350 mm', () => {
    const zespolona = structuredClone(p);
    for (const q of zespolona.belka.podpory) { q.szerokosc = 350; q.zespolona = true; }
    const w = pytaj(zespolona, wpis('M', przeslo(0), '150.1'), wpis('M', podpora(1), '-162'));
    expect(w.dopasowania[0]!.powody).toEqual(['ciezarPrzeslami']);
  });
});

describe('moment nad podporą, q·l²/8 na dwóch przęsłach po 6 m', () => {
  /** Sam ciężar stały ze współczynnikiem 1, więc liczby są z jednego wzoru: M = 20·36/8 = 90 i R = 1,25·20·6 = 150. Podpora ma 400 mm. */
  const dwa = (zespolona: boolean) => {
    const p = nowyProjekt();
    p.belka = { dlugosc: 12, podpory: przegubowe([0, 6, 12], { szerokosc: 400, zespolona }) };
    p.ciezarWlasny = false;
    p.parametry = { ...p.parametry, kombinacja: '6.10', gammaGsup: 1 };
    p.obciazenia = [liniowe('g', 'G', 20, 0, 12)];
    return p;
  };
  const wOsi = 90;
  const szczyt = 90 - (150 * 0.4) / 8;
  const lico = 90 - 75 * 0.2 + (20 * 0.2 ** 2) / 2;
  const wPrzesle = wpis('M', przeslo(0), ((9 * 20 * 36) / 128).toFixed(1));
  const powod = (zespolona: boolean, M: number) => { const w = pytaj(dwa(zespolona), wPrzesle, wpis('M', podpora(1), (-M).toFixed(1))); return [w.wniosek, w.wlasne[1], ...(w.dopasowania[0]?.nazwy ?? [])]; };

  it('belka, która leży, sama ma szczyt mniejszy o F·t/8', () => {
    expect(powod(false, szczyt)).toEqual(['zgodne', expect.closeTo(-szczyt, 6)]);
    expect(powod(false, wOsi)).toEqual(['jeden', expect.closeTo(-szczyt, 6), 'Moment w osi podpory']);
    expect(powod(false, lico)).toEqual([expect.stringMatching(/jeden|raczej/), expect.closeTo(-szczyt, 6), 'Moment w licu podpory']);
  });

  it('belka zespolona sama ma moment w licu', () => {
    expect(powod(true, lico)).toEqual(['zgodne', expect.closeTo(-lico, 6)]);
    expect(powod(true, wOsi)).toEqual(['jeden', expect.closeTo(-lico, 6), 'Moment w osi podpory']);
    expect(powod(true, szczyt)).toEqual(['jeden', expect.closeTo(-lico, 6), 'Szczyt nad podporą mniejszy o F·t/8']);
  });
});

describe('żebro na podciągu', () => {
  it('moment, który zniknął nad podciągiem, prowadzi do podpory, która się ugina, z jej prawdziwą sztywnością', () => {
    const p = nowyProjekt();
    p.belka = { dlugosc: 10, podpory: przegubowe([0, 5, 10]) };
    p.obciazenia = [liniowe('g', 'G', 12, 0, 10), liniowe('q', 'A', 10, 0, 10)];
    const w = pytaj(p, wpis('M', podpora(1), '-53.3'), wpis('M', przeslo(0), '83.8'));
    expect(przygotujRachunek(p)!.licz({ wielkosc: 'M', miejsce: podpora(1) }, { nadPodpora: 'os' })).toBeCloseTo(-103.4, 1);
    // Robot podaje moment w osi, a ten nad ugiętym podciągiem też.
    expect(w.dopasowania[0]!.powody).toEqual(['podpory', 'nadPodpora']);
    // Podciąg 350 × 600 o rozpiętości 6 m: 48·E·I/L³.
    const k = (48 * 32.8e6 * ((0.35 * 0.6 ** 3) / 12)) / 6 ** 3;
    expect((w.dopasowania[0]!.zalozenia.podpory as number) / k).toBeCloseTo(1, 1);
  });
});
