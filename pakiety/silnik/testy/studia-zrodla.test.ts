/**
 * Zadania z materiałów akademickich, policzone przez program i porównane z odpowiedzią ze źródła. Dane i wyniki są cytowane, rozwiązania nie.
 *
 * [K]  M. Kuczma, Politechnika Poznańska, Linie wpływu w belce statycznie niewyznaczalnej, przykład liczbowy,
 *      http://mieczyslaw.kuczma.pracownik.put.poznan.pl/linie-wplywu-w-belce-statycznie%20niewyznaczalnej_MKuczma.pdf
 * [G]  A. Gawęcki, Politechnika Poznańska, Mechanika materiałów i konstrukcji prętowych, rozdz. 15, przykład 4 i rys. 15.14,
 *      https://mieczyslaw.kuczma.pracownik.put.poznan.pl/15.pdf
 * [B]  M. Bartoszek, Politechnika Śląska, Linie wpływu i obwiednie na przykładzie belki gerberowskiej, s. 4 i 9,
 *      https://repolis.bg.polsl.pl/Content/75623/Bartoszek_Marek_2025_MECHANIKA-BUDOWLI_Ustr-Stat-WYZNACZALNE_Linie-wplywu-i-obwiednie.pdf
 * [P]  W. Pakos, Politechnika Wrocławska, Belka wieloprzęsłowa przegubowa, przykład rozwiązania,
 *      https://zdb.pwr.edu.pl/pakos/do_pobrania/MATERIALY%20DYDAKTYNCZE_BELKA_rev_01.pdf
 * [PG] Politechnika Gdańska, Zadanie z konstrukcji betonowych,
 *      https://wilis.pg.edu.pl/documents/20614119/0/KB-%C5%BBELBET-PJ_Paulina%20Janikowska.pdf
 * [Pę] J. Pędziwiatr, Wstęp do projektowania konstrukcji żelbetowych wg PN-EN 1992-1-1:2008, Dolnośląskie Wydawnictwo Edukacyjne, przykłady 1 i 2
 *      do rozdziału trzeciego, s. 99-106.
 */
import { describe, expect, it } from 'vitest';
import {
  liniaWplywu, najgorszeUstawienie, RODZAJE_PRZEGUBOW, rzedna, silyWPrzedzialach, ukladKrokami, wymiarujZginanie, wynikZLinii, zbudujModel,
  type IdRodzajuPrzegubu, type Model, type Obciazenie, type Podpora, type Projekt, type PrzegubBelki, type WielkoscWplywu,
} from '../src/index.ts';
import { obciazeniaPolozone } from '../src/statyka/belka.ts';
import { wielomian } from '../src/statyka/sily-w-przedzialach.ts';
import { belkaNaPodporach, liniowe, podpora, policz, sila, swobodna } from './pomoc.ts';

const przegub = (id: string, x: number, rodzaj: IdRodzajuPrzegubu = 'przegub'): PrzegubBelki => ({ id, x, zwalnia: { ...RODZAJE_PRZEGUBOW[rodzaj].zwalnia } });
const moment = (id: string, x: number, M: number): Obciazenie => ({ id, nazwa: id, dzialanie: 'G', rodzaj: 'moment', x, M });
const wzdluz = (id: string, x: number, P: number): Obciazenie => ({ ...sila(id, 'G', x, P), pochylenie: 90 } as Obciazenie);
const na = (L: number, podpory: Podpora[], obciazenia: Obciazenie[] = [], przeguby: PrzegubBelki[] = []): Projekt =>
  belkaNaPodporach([0], L, obciazenia, (p) => { p.belka = { dlugosc: L, podpory, ...(przeguby.length > 0 && { przeguby }) }; });
const linia = (m: Model, w: WielkoscWplywu) => {
  const l = liniaWplywu(m, w)!;
  return { l, w: (x: number, strona: 'lewa' | 'prawa' = 'prawa') => rzedna(l, x)[strona], max: najgorszeUstawienie(l, 1), min: najgorszeUstawienie(l, -1) };
};
const blisko = (jest: number, ma: number, tolerancja = 1e-9) => expect(Math.abs(jest - ma), `${jest} zamiast ${ma}`).toBeLessThan(tolerancja);

describe('[K] belka utwierdzona i podparta sprężyście, linie wpływu trzeciego stopnia', () => {
  const EI = (() => { const m = zbudujModel(na(6, [podpora('B', 6, 'utwierdzenie')])); return m.beton.Ecm * m.geometria.I * 1e-9; })();
  const sprezyna = podpora('A', 0, 'sprezysta', { wiezy: { pion: { sztywnosc: EI / 10 }, wzdluz: 'wolny', obrot: 'wolny' } });
  const m = zbudujModel(na(6, [sprezyna, podpora('B', 6, 'utwierdzenie')], [liniowe('q', 'G', 1, 0, 6)]));
  const [RA, RB, MB, Ma, Ta] = ([{ rodzaj: 'R', idPodpory: 'A' }, { rodzaj: 'R', idPodpory: 'B' }, { rodzaj: 'M', x: 6 }, { rodzaj: 'M', x: 4 }, { rodzaj: 'V', x: 4 }] as const).map((w) => linia(m, w));

  it('wzory (18) i (31) do (34) w całej belce', () => {
    for (let x = 0; x <= 6; x += 0.25) {
      blisko(RA!.w(x), (x ** 3 - 108 * x + 432) / 492);
      blisko(RB!.w(x), (-(x ** 3) + 108 * x + 60) / 492);
      blisko(MB!.w(x), (x ** 3 - 26 * x - 60) / 82);
      // W drugiej części wzoru (33) wydrukowano 118. To pomyłka: linia nie byłaby ciągła, a dalej źródło podaje 64/123 i -4/41, które wychodzą ze 108.
      blisko(Ma!.w(x), (4 / 492) * (x <= 4 ? x ** 3 + 15 * x - 60 : x ** 3 - 108 * x + 432));
      blisko(Ta!.w(x, x === 4 ? 'lewa' : 'prawa'), (x ** 3 - 108 * x + (x <= 4 ? -60 : 432)) / 492);
    }
  });

  it('najgorsze miejsca siły: 2,944 m i 1,354 dla utwierdzenia, 64/123 pod przekrojem, zero w 2,695 m', () => {
    blisko(MB!.min!.sila.x, 2.944, 5e-4);
    blisko(MB!.min!.sila.rzedna, -1.354, 5e-4);
    blisko(Ma!.max!.sila.x, 4);
    blisko(Ma!.max!.sila.rzedna, 64 / 123);
    blisko(Ma!.max!.odcinki[0]!.od, 2.695, 5e-4);
    blisko(Ma!.min!.sila.rzedna, -20 / 41);
  });

  it('obciążenie na całej długości: całki 81/41, 165/41, -252/41, -4/41 i -83/41', () => {
    const q = obciazeniaPolozone(m);
    [81, 165, -252, -4, -83].forEach((licznik, i) => blisko(wynikZLinii([RA, RB, MB, Ma, Ta][i]!.l, q), licznik / 41));
  });
});

describe('[G] belka przegubowa z przykładu 4', () => {
  const p = na(14.5, [podpora('1', 0, 'przegubowaPrzesuwna'), podpora('4', 6, 'przegubowaPrzesuwna'), podpora('8', 14.5, 'utwierdzenie')], [
    liniowe('q', 'G', 20, 0, 3), moment('M', 4.5, -12), sila('P6', 'G', 9.5, 32), sila('P7', 'G', 11.5, -45), wzdluz('N', 0, -30),
  ], [przegub('5', 7.5), przegub('7', 11.5)]);
  const m = zbudujModel(p);
  const V4 = linia(m, { rodzaj: 'R', idPodpory: '4' });
  const V8 = linia(m, { rodzaj: 'R', idPodpory: '8' });
  const M8 = linia(m, { rodzaj: 'M', x: 14.5 });
  const M2 = linia(m, { rodzaj: 'M', x: 3 });
  const Q3 = linia(m, { rodzaj: 'V', x: 4.5 });

  it('rzędne z rysunku 15.14', () => {
    blisko(V4.w(7.5), 1.25);
    blisko(V8.w(11.5), 1);
    blisko(V8.w(14.5), 1);
    blisko(M8.w(11.5), -3);
    blisko(M2.w(3), 1.5);
    blisko(Q3.w(4.5, 'lewa'), -0.75);
    blisko(Q3.w(4.5, 'prawa'), 0.25);
  });

  it('siły odczytane z linii: Q₃ = -17 kN, V₄ = 33 kN, V₈ = -29 kN, M₈ = 87 kNm', () => {
    const q = obciazeniaPolozone(m);
    [[Q3, -17], [V4, 33], [V8, -29], [M8, 87], [M2, 39]].forEach(([l, ma]) => blisko(wynikZLinii((l as typeof Q3).l, q), ma as number));
  });

  it('reakcje krok po kroku, zaczynając od belki zawieszonej między przegubami', () => {
    const { analiza, model } = policz(p);
    const u = ukladKrokami(model, analiza.reakcje.teraz);
    expect([u.wyznaczalnosc.podstawienie, u.stopien, u.metoda]).toEqual(['5 - 3 - 2', 0, null]);
    expect(u.kroki.map((k) => k.symbol)).toEqual(['V_{p1}', 'V_{p2}', 'R_{1}', 'R_{4}', 'R_{8}', 'M_{8}', 'H_{8}']);
    // W przegubie stoi siła 45 kN w górę. Silnik oddaje ją części po prawej, tak jak źródło.
    [16, -16, 43, 33, -29, -87, -30].forEach((ma, i) => blisko(u.kroki[i]!.wynik, ma));
  });
});

describe('[B] belka z trzema przegubami i pięcioma podporami, a = 2 m', () => {
  const a = 2;
  const osie = [1, 4.5, 7.5, 10.5, 12.75].map((v) => v * a);
  const m = zbudujModel(na(13.5 * a, osie.map((x, i) => podpora('BDEGI'[i]!, x, i === 1 ? 'przegubowaNieprzesuwna' : 'przegubowaPrzesuwna')), [liniowe('g', 'G', 4, 0, 13.5 * a)],
    [3, 8.5, 11.25].map((v, i) => przegub('CFH'[i]!, v * a))));
  const [RB, RD, RE] = ['B', 'D', 'E'].map((idPodpory) => linia(m, { rodzaj: 'R', idPodpory }));

  it('rzędne linii wpływu reakcji', () => {
    for (const [l, punkty] of [
      [RB, [[0, 1.5], [1, 1], [3, 0], [13.5, 0]]],
      [RD, [[0, -0.75], [1, 0], [3, 1.5], [4.5, 1], [7.5, 0], [8.5, -1 / 3], [10.5, 0], [11.25, 1 / 8]]],
      [RE, [[0, 0.25], [1, 0], [3, -0.5], [4.5, 0], [7.5, 1], [8.5, 4 / 3], [10.5, 0], [11.25, -0.5]]],
    ] as const) for (const [x, ma] of punkty) blisko(l!.w(x * a), ma);
    // Na rysunku prawy koniec linii R_D ma 1/16, a z podobieństwa trójkątów, 0,125·0,75/1,5, wychodzi to samo.
    blisko(RD!.w(13.5 * a), -1 / 16);
  });

  it('najgorsze ustawienie dla R_D: siła nad przegubem C, obciążenie na B-E i G-I, pole 321/64·a', () => {
    const { max, min } = RD!;
    blisko(max!.sila.x, 3 * a);
    blisko(max!.sila.rzedna, 1.5);
    expect(max!.odcinki.map((o) => [o.od, o.do].map((v) => Math.round((v / a) * 1e6) / 1e6))).toEqual([[1, 7.5], [10.5, 12.75]]);
    blisko(max!.pole, (321 / 64) * a);
    blisko(min!.sila.rzedna, -0.75);
    blisko(min!.pole, (-115 / 128) * a);
  });

  it('reakcje od ciężaru: 2,25, 4,117, 2,781, 2,664 i 1,6875 razy q·a', () => {
    const { analiza, model } = policz(m.projekt);
    const u = ukladKrokami(model, analiza.reakcje.teraz);
    const R = Object.fromEntries(u.kroki.map((k) => [k.symbol, k.wynik / (4 * a)]));
    [['B', 2.25], ['D', 4.117], ['E', 2.781], ['G', 341 / 128], ['I', 27 / 16]].forEach(([id, ma]) => blisko(R[`R_{${id}}`]!, ma as number, 6e-4));
  });
});

describe('[P] utwierdzenie, łyżwa, podpora i przegub: reakcje i wzory w przedziałach', () => {
  const p = na(14, [podpora('A', 0, 'utwierdzenie'), podpora('B', 5, 'przegubowaPrzesuwna'), podpora('C', 14, 'przegubowaPrzesuwna')],
    [liniowe('q', 'G', 1, 0, 9), sila('P3', 'G', 10.5, -2), sila('P2', 'G', 12, 4), moment('M', 12, 8)], [przegub('1', 2, 'lyzwa'), przegub('2', 9)]);
  const { analiza, model } = policz(p);
  const przedzialy = silyWPrzedzialach(model, analiza.reakcje.teraz);
  const w = (sila: 'V' | 'M', x: number) => { const q = przedzialy.find((o) => x >= o.od && x < o.do)!; return wielomian(q[sila], x - q.od); };

  it('reakcje 2, 5,6 i 3,4 kN i moment 0,1 kNm z równań równowagi', () => {
    const u = ukladKrokami(model, analiza.reakcje.teraz);
    const wynik = Object.fromEntries(u.kroki.map((k) => [k.symbol, k.wynik]));
    for (const [symbol, ma] of [['R_{A}', 2], ['R_{B}', 5.6], ['R_{C}', 3.4], ['M_{A}', 0.1], ['H_{A}', 0]] as const) blisko(wynik[symbol]!, ma);
    expect(u.stopien).toBe(0);
    for (const k of u.sprawdzenie) expect(k.wynik, k.nazwa).toBe(0);
  });

  it('przedział A-B: M(x) = 0,1 + 2x - x²/2 i V(x) = 2 - x', () => {
    for (let x = 0; x < 5; x += 0.5) { blisko(w('M', x), 0.1 + 2 * x - x ** 2 / 2); blisko(w('V', x), 2 - x); }
  });

  it('przedział B-2: ekstremum 0,98 kNm, 1,4 m przed przegubem, tam gdzie V = 0', () => {
    for (let x = 5; x < 9; x += 0.5) { const t = 9 - x; blisko(w('M', x), 3.4 * (5 + t) - 8 - 4 * (3 + t) + 2 * (1.5 + t) - t ** 2 / 2); blisko(w('V', x), -1.4 + t); }
    const q = przedzialy.find((o) => o.od === 5)!;
    expect(q.zeraV).toEqual([expect.closeTo(7.6, 9)]);
    expect(q.ekstrema).toEqual([{ x: expect.closeTo(7.6, 9), M: expect.closeTo(0.98, 9) }]);
  });
});

describe('wymiarowanie na zginanie', () => {
  /** Belka swobodna z ciężarem dobranym tak, żeby M_Ed było równe podanemu. Współczynnik 1, żeby obciążenie weszło wprost. */
  const zMomentem = (M: number, zmien: (p: Projekt) => void) => {
    const L = 8;
    const { model, analiza } = policz(swobodna(L, [liniowe('q', 'G', (8 * M) / L ** 2, 0, L)], (p) => {
      Object.assign(p.parametry, { kombinacja: '6.10', gammaGsup: 1, gammaGinf: 1 });
      zmien(p);
    }));
    return wymiarujZginanie(model, analiza, 'dol')!;
  };

  /** Pręty tak grube, żeby wystarczyły dwa w jednej warstwie, i otulina, przy której środek prętów leży `a1` od krawędzi, jak w zadaniu. */
  const prety = (p: Projekt, a1: number, srednica: number) => Object.assign(p.zbrojenie, {
    otulina: a1 - 8 - srednica / 2, prety: [{ id: 'd', polozenie: 'dol', warstwa: 1, liczba: 2, srednica, odX: 0, doX: 8 }],
  });

  it('[PG] teownik rzeczywiście teowy na granicy: ξ_eff,lim = 0,493 i A_s1 = 28,53 cm²', () => {
    const w = zMomentem(438.4, (p) => {
      p.przekroj = { ksztalt: 'teowy', bw: 200, h: 500, bf: 400, hf: 150, polka: 'gora' };
      Object.assign(p.materialy, { beton: 'C25/30', stalPodluzna: 'B500SP' });
      Object.assign(p.parametry, { gammaC: 1.5, gammaS: 1.15, alfaCC: 1 });
      prety(p, 50, 45);
    });
    blisko(w.xiEffLim, 0.493, 1e-3);
    blisko(w.xiEff!, 0.493, 1e-3);
    blisko(w.As1, 2853, 4);
    expect(w.As2).toBe(0);
    expect(w.kroki.map((k) => k.symbol)).toContain('M_1');
  });

  /** Książka liczy z f_cd zaokrąglonym do 21,4 MPa i stalą o f_yd = 420 MPa. */
  const ksiazka = (p: Projekt) => {
    Object.assign(p.materialy, { beton: 'C30/37', stalPodluzna: 'B500SP' });
    Object.assign(p.parametry, { gammaC: 30 / 21.4, gammaS: 500 / 420, alfaCC: 1 });
  };

  it('[Pę] prostokąt 400 × 700, 696 kNm: ξ = 0,216, 28,61 cm² i 6 prętów 25 mm w jednym rzędzie', () => {
    const w = zMomentem(696, (p) => { ksiazka(p); p.przekroj = { ksztalt: 'prostokat', b: 400, h: 700 }; prety(p, 50, 25); });
    blisko(w.xiEff!, 0.216, 1e-3);
    blisko(w.As1, 2861, 5);
    expect(w.prety).toMatchObject({ liczba: 6, srednica: 25, warstwy: 1 });
  });

  it('[Pę] teownik 300/500 × 700 z półką 100 mm, 688 kNm: M_f = 628 kNm, ξ = 0,1848 i 28,23 cm²', () => {
    const w = zMomentem(688, (p) => { ksiazka(p); p.przekroj = { ksztalt: 'teowy', bw: 300, h: 700, bf: 500, hf: 100, polka: 'gora' }; prety(p, 63, 50); });
    blisko(w.kroki.find((k) => k.symbol === 'M_f')!.wynik, 628, 1.5);
    blisko(w.xiEff!, 0.1848, 5e-4);
    blisko(w.As1, 2823, 6);
  });

  it('[Pę] ta sama belka z półką po stronie rozciąganej, 387 kNm: liczy się sam środnik, ξ = 0,1616 i 15,7 cm²', () => {
    const w = zMomentem(387, (p) => { ksiazka(p); p.przekroj = { ksztalt: 'teowy', bw: 300, h: 700, bf: 500, hf: 100, polka: 'dol' }; prety(p, 63, 50); });
    blisko(w.xiEff!, 0.1616, 5e-4);
    blisko(w.As1, 1570, 6);
    expect(w.kroki.map((k) => k.symbol)).not.toContain('M_f');
  });
});
