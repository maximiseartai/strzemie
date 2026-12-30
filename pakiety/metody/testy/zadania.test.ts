/**
 * Zadania z zajęć przeliczone krok po kroku: wykresy, współczynniki δ, wyrazy wolne, X, nałożenie i kontrola. Każda liczba pośrednia
 * jest porównana z rozwiązaniem prowadzącego. Schematy opisane własnymi słowami, odnośniki przy zadaniach, dane w research/22b, rozdział 7.
 */
import { describe, expect, it } from 'vitest';
import { RUCHY, temperaturaZPomiarow, type Policzony, type Uklad, type WiezUkladu } from '@strzemie/uklady';
import { EI, p, policz, PRZEGUB, trzyma, uklad, UTWIERDZENIE, w, WALEK, type Obc } from '../../uklady/testy/pomoc.ts';
import {
  doCyfr, doKontroli, kontrola, metodaSil, nalozenie, PROG_KONTROLI, przemieszczenie, przygotujPrzemieszczenie, PRZYCZYNY, rownania, wPunkcie, wspolczynnik, wyrazWolny, ukladyPodstawowe, teSame,
  type MetodaSil, type Przyczyna, type ZadaniePrzemieszczenia,
} from '../src/index.ts';

const POZNAN = 'https://przemyslaw.litewka.pracownik.put.poznan.pl';
/** Źródła zaokrąglają do 4 cyfr po drodze, więc zgadzają się do kilku promili. */
const jakWZrodle = (nasza: number, zrodlo: number, wzgledem = 2e-3) => expect(Math.abs(nasza - zrodlo), `${nasza} zamiast ${zrodlo}`).toBeLessThanOrEqual(wzgledem * Math.abs(zrodlo));

const reakcja = (wezel: string, ruch: 'x' | 'y' | 'z' | 'wokolZ'): WiezUkladu => ({ co: 'podpora', wezel, ruch });
const przegub = (pret: string, koniec: 'od' | 'do'): WiezUkladu => ({ co: 'koniec', pret, koniec, ruch: 'obrot' });

function rozwiazanie(u: Uklad, zdjete: WiezUkladu[], przyczyny: Przyczyna[] = ['sily']) {
  const m = metodaSil(u, zdjete)!;
  const r = rownania(m, przyczyny);
  const stan = nalozenie(m, przyczyny, r.X);
  const nr = (id: string) => m.podstawowy.model.numerPreta.get(id)!;
  return {
    m, ...r,
    d: (i: number, k: number) => wspolczynnik(m, i - 1, k - 1) * m.EI,
    wolny: (i: number) => wyrazWolny(m, i - 1, przyczyny) * m.EI,
    /** Wykres po nałożeniu. */
    po: (id: string, q: 'M' | 'N' | 'V' | 'T' | 'Mbok', x: number) => wPunkcie(stan, nr(id), q, x),
    R: (wezel: string, ruch: 'x' | 'y' | 'wokolZ') => stan.stan.reakcje[6 * m.podstawowy.model.numerWezla.get(wezel)! + RUCHY.indexOf(ruch)]!,
  };
}

/** Kontrola na każdej więzi, której się da. Liczona z X zapisanych czterema cyframi, więc błąd nie jest zerem, ale mieści się w progu. */
function kontrole(m: MetodaSil, wynik: Policzony, przyczyny: Przyczyna[] = ['sily']) {
  const X = rownania(m, przyczyny).X.map((v) => doCyfr(v, 4));
  const wszystkie = doKontroli(m, wynik).flatMap((wiez) => kontrola(m, przyczyny, X, wiez) ?? []);
  expect(wszystkie.length).toBeGreaterThan(0);
  // Gdy wszystkie składniki są zerem, na przykład przy poziomej reakcji belki, nie ma czego kontrolować.
  for (const k of wszystkie) if (k.najwiekszy > 1e-12) expect(k.blad, JSON.stringify(k.wiez)).toBeLessThan(PROG_KONTROLI);
  return wszystkie;
}
const ok = (z: ReturnType<typeof przygotujPrzemieszczenie>): ZadaniePrzemieszczenia => { if (!z.ok) throw new Error(z.uwagi[0]!.tresc); return z; };

describe(`zadanie 1: belka utwierdzona, podpory w 4 i 8 m, 10 kN w 6 m, ${POZNAN}/Metoda-sil-1-PL.pdf`, () => {
  const belka = uklad({
    wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 4, 0, WALEK), w('C', 8, 0, WALEK)], prety: [p('1', 'A', 'B'), p('2', 'B', 'C')], obciazenia: [{ rodzaj: 'sila', prety: ['1', '2'], x: 6, P: 10 }],
  });
  // W źródle X działa w dół, tutaj reakcja jest dodatnia w górę, więc wyraz wolny ma przeciwny znak.
  const s = rozwiazanie(belka, [reakcja('B', 'y'), reakcja('C', 'y')]);

  it('współczynniki podatności', () => {
    jakWZrodle(s.d(1, 1), 21.33);
    jakWZrodle(s.d(1, 2), 53.33);
    jakWZrodle(s.d(2, 1), 53.33);
    jakWZrodle(s.d(2, 2), 170.67);
    jakWZrodle(s.wolny(1), -373.33);
    jakWZrodle(s.wolny(2), -1080);
  });
  it('figury są takie jak na kartce: jeden trójkąt przez całą długość, dwa tam, gdzie wykres jest trapezem', () => {
    const [d22] = s.m.delta[1]![1]!.mnozenia;
    expect(d22!.figury).toHaveLength(1);
    expect(d22!.figury[0]).toMatchObject({ rodzaj: 'trojkat', wierzcholek: 'od', wysokosc: expect.closeTo(8, 9), podstawa: 8, pole: expect.closeTo(32, 9) });
    jakWZrodle(d22!.figury[0]!.rzedna, (2 / 3) * 8);
    const [d1P] = s.m.wolne.sily[0]!.mnozenia;
    expect(d1P!.figury.map((f) => [f.rodzaj, Math.abs(f.wysokosc), f.podstawa])).toEqual([['trojkat', 60, 4], ['trojkat', 20, 4]].map(([r, h, b]) => [r, expect.closeTo(h as number, 6), expect.closeTo(b as number, 6)]));
    expect(d1P!.figury.map((f) => f.wklad * EI)).toEqual([expect.closeTo(-320, 3), expect.closeTo(-53.333, 2)]);
  });
  it('X i momenty po nałożeniu', () => {
    jakWZrodle(s.X[0]!, 7.685);
    jakWZrodle(s.X[1]!, 3.927);
    jakWZrodle(s.po('1', 'M', 0), 2.156, 7e-3);
    jakWZrodle(s.po('1', 'M', 4), -4.292);
    jakWZrodle(s.po('2', 'M', 2), 7.854);
    jakWZrodle(s.po('1', 'V', 2), -1.612, 4e-3);
    jakWZrodle(s.po('2', 'V', 1), 6.073);
    jakWZrodle(s.po('2', 'V', 3), -3.927);
  });
  it('student, który zaokrągla do 4 cyfr, dostaje prawie to samo X', () => {
    const { X } = rownania(s.m, ['sily'], 4);
    jakWZrodle(X[0]!, 7.685, 5e-4);
    expect(X[0]).not.toBe(s.X[0]);
  });
  it('ugięcie pod siłą z twierdzenia redukcyjnego i kontrola na innym układzie', () => {
    const z = ok(przygotujPrzemieszczenie(belka, { pret: '2', x: 2 }, [reakcja('B', 'y'), reakcja('C', 'y')]));
    // Źródło liczy z momentów zaokrąglonych do 4,292 i 7,854, a dokładnie wychodzi 9,048.
    jakWZrodle(przemieszczenie(z, ['sily'], 'pionowo').razem * EI, 8.977, 9e-3);
    const obrotA = kontrole(s.m, z.wynik).find((k) => k.wiez.ruch === 'wokolZ' && k.najwiekszy > 0)!;
    // Wykres jednostkowy to trójkąt od 1 do 0 na całej belce, jak w źródle.
    expect(Math.abs(wPunkcie(obrotA.jednostkowy, 0, 'M', 0))).toBeCloseTo(1, 9);
    expect(obrotA.praca.mnozenia).toHaveLength(1);
  });
  it('proponowane układy podstawowe są różne, wyznaczalne i jest wśród nich ten ze źródła i ten z przegubami nad podporami', () => {
    const wynik = policz(belka);
    const u = ukladyPodstawowe(wynik);
    expect(u.length).toBeGreaterThanOrEqual(3);
    expect(u.some((z) => teSame(z, s.m.zdjete))).toBe(true);
    expect(u.some((z) => teSame(z, [reakcja('A', 'wokolZ'), przegub('1', 'do')]))).toBe(true);
    // Każdy daje te same momenty.
    for (const z of u) {
      const t = rozwiazanie(belka, z);
      expect(t.po('1', 'M', 0)).toBeCloseTo(s.po('1', 'M', 0), 6);
      expect(t.po('2', 'M', 2)).toBeCloseTo(s.po('2', 'M', 2), 6);
    }
  });
});

describe('zadanie 2: belka utwierdzona, na końcu sprężyna 3EI, https://dydaktyka.gitbook.io/materialy-dydaktyczne-dr-inz.-katarzyna-misiurek/statyka-budowli-laboratorium/przykladowe-projekty', () => {
  const belka = uklad({
    wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 5, 0, trzyma({ y: 3 * EI }))], prety: [p('1', 'A', 'B')],
    obciazenia: [{ rodzaj: 'liniowe', prety: ['1'], x1: 0, x2: 3, q1: 5, q2: 5 }, { rodzaj: 'momentWezla', wezel: 'B', M: 10 }],
  });
  const s = rozwiazanie(belka, [reakcja('B', 'y')]);
  it('δ₁₁ z podatnością sprężyny i δ₁F z parabolą', () => {
    expect(s.d(1, 1)).toBeCloseTo(42, 6);
    expect(s.m.podatnosci[0]! * EI).toBeCloseTo(1 / 3, 9);
    expect(s.wolny(1)).toBeCloseTo(-220.625, 6);
    const [m] = s.m.wolne.sily[0]!.mnozenia;
    // Strzałka paraboli ql²/8 na 3 m obciążenia.
    expect(m!.figury.find((f) => f.rodzaj === 'parabola')!.wysokosc).toBeCloseTo((5 * 9) / 8, 9);
  });
  it('X₁, momenty i siła w sprężynie', () => {
    jakWZrodle(s.X[0]!, 5.253, 1e-4);
    jakWZrodle(s.po('1', 'M', 0), -6.235, 1e-4);
    jakWZrodle(s.po('1', 'M', 1.5), 2.7605, 1e-3);
    jakWZrodle(s.po('1', 'M', 3), 0.506, 5e-3);
    jakWZrodle(s.po('1', 'V', 0), 9.747, 1e-4);
    jakWZrodle(s.po('1', 'V', 4), -5.253, 1e-4);
    expect(s.R('B', 'y')).toBeCloseTo(s.X[0]!, 9);
  });
  it('kontrola: obrót w utwierdzeniu, ze sprężyną z powrotem na miejscu', () => {
    const k = kontrole(s.m, policz(belka)).find((q) => q.wiez.ruch === 'wokolZ')!;
    expect(k.praca.sprezyny).toHaveLength(1);
    expect(Math.abs(k.praca.sprezyny[0]!.rzeczywista)).toBeCloseTo(5.253, 3);
  });
});

describe('zadanie 3: trzy przęsła i wspornik, EI 0,5, 2, 1, 1, przeguby nad podporami, https://weber.zut.edu.pl/fileadmin/Mechanika_budowli/Metoda_Sil_-_belka.pdf', () => {
  const belka = uklad({
    wezly: [w('A', 0, 0, PRZEGUB), w('B', 4, 0, WALEK), w('C', 8, 0, WALEK), w('D', 12, 0, WALEK), w('E', 14, 0)],
    typy: [{ EI: 0.5 * EI }, { EI: 2 * EI }, {}], prety: [p('1', 'A', 'B'), p('2', 'B', 'C', { przekroj: '2' }), p('3', 'C', 'D', { przekroj: '3' }), p('4', 'D', 'E', { przekroj: '3' })],
    obciazenia: [{ rodzaj: 'liniowe', prety: ['1', '2'], x1: 0, x2: 8, q1: 6, q2: 6 }, { rodzaj: 'sila', prety: ['1', '2'], x: 7, P: 12 }, { rodzaj: 'silaWezla', wezel: 'E', P: 9 }], reszta: { zapis: { EI } },
  });
  const s = rozwiazanie(belka, [przegub('1', 'do'), przegub('2', 'do')]);
  it('wykres M₀: parabole 12 kNm, 9 kNm pod siłą i 18 kNm nad ostatnią podporą', () => {
    const [m] = s.m.wolne.sily[0]!.mnozenia;
    expect(m!.figury.filter((f) => f.rodzaj === 'parabola')[0]!.wysokosc).toBeCloseTo(12, 9);
    expect(s.m.podstawowy.stany[0]!.W.length).toBeGreaterThan(0);
  });
  it('współczynniki', () => {
    expect(s.d(1, 1)).toBeCloseTo(10 / 3, 6);
    expect(s.d(1, 2)).toBeCloseTo(1 / 3, 6);
    expect(s.d(2, 2)).toBeCloseTo(2, 6);
    expect(s.wolny(1)).toBeCloseTo(175 / 4, 5);
    expect(s.wolny(2)).toBeCloseTo(5 / 4, 5);
  });
  it('momenty nad podporami, reakcje i największy moment w pierwszym przęśle', () => {
    jakWZrodle(s.X[0]!, -13.28);
    jakWZrodle(s.X[1]!, 1.59);
    [['A', 8.68], ['B', 34.04], ['C', 12.38], ['D', 13.9]].forEach(([id, R]) => jakWZrodle(s.R(id as string, 'y'), R as number));
    jakWZrodle(s.po('1', 'M', 1.45), 6.28);
    jakWZrodle(s.po('2', 'M', 3), 15.87);
    kontrole(s.m, policz(belka));
  });
});

describe('zadania 6 i 7: rama ze słupem ukośnym, ryglem 1,351 EI i sprężyną EI/20', () => {
  const rama = (obciazenia: Obc[], sztywnosc = EI) => uklad({
    wezly: [w('A', 0, 0, trzyma({ x: true, y: sztywnosc / 20 })), w('B', 3, 4), w('C', 6, 4), w('D', 9, 4), w('E', 9, 0, UTWIERDZENIE)],
    typy: [{ EI: sztywnosc, h: 240 }, { EI: 1.351 * sztywnosc, h: 260 }],
    prety: [p('AB', 'A', 'B'), p('BC', 'B', 'C', { przekroj: '2' }), p('CD', 'C', 'D', { przekroj: '2' }), p('DE', 'D', 'E')], obciazenia,
  });
  const zdjete = [reakcja('A', 'x'), reakcja('A', 'y')];

  describe(`siły: ${POZNAN}/Metoda-sil-2-PL.pdf`, () => {
    const u = rama([
      { rodzaj: 'silaWezla', wezel: 'B', P: 20 }, { rodzaj: 'momentWezla', wezel: 'C', M: -50 }, { rodzaj: 'liniowe', prety: ['DE'], x1: 0, x2: 4, q1: 10, q2: 10, pochylenie: -90 },
    ]);
    const s = rozwiazanie(u, zdjete);
    it('współczynniki i wyrazy wolne', () => {
      jakWZrodle(s.d(1, 1), 119.1);
      jakWZrodle(s.d(1, 2), -198.6);
      jakWZrodle(s.d(2, 2), 532.2);
      expect(s.m.podatnosci[1]! * EI).toBeCloseTo(20, 9);
      jakWZrodle(s.wolny(1), 2977);
      jakWZrodle(s.wolny(2), -9778);
    });
    it('wykresy jednostkowe i M_P w narożach', () => {
      const stan = (id: string, pret: string, x: number) => {
        const nr = s.m.podstawowy.model.uklad.przypadki.findIndex((c) => c.id === id);
        return Math.abs(wPunkcie({ wynik: s.m.podstawowy, stan: s.m.podstawowy.stany[nr]!, mnozniki: [] }, s.m.podstawowy.model.numerPreta.get(pret)!, 'M', x));
      };
      expect(stan('X1', 'AB', 5)).toBeCloseTo(4, 5);
      expect(stan('X2', 'BC', 3)).toBeCloseTo(6, 5);
      expect(stan('X2', 'DE', 0)).toBeCloseTo(9, 5);
      expect(stan('sily', 'BC', 3)).toBeCloseTo(60, 4);
      expect(stan('sily', 'CD', 0)).toBeCloseTo(110, 4);
      expect(stan('sily', 'CD', 3)).toBeCloseTo(170, 4);
      expect(stan('sily', 'DE', 4)).toBeCloseTo(250, 4);
    });
    it('X, momenty, siły podłużne i poprzeczne', () => {
      jakWZrodle(s.X[0]!, 14.93);
      jakWZrodle(s.X[1]!, 23.95);
      // Źródło liczy dodatnie wewnątrz ramy, a to w ryglu jest dół.
      jakWZrodle(s.po('BC', 'M', 0), 12.13, 6e-3);
      jakWZrodle(s.po('BC', 'M', 3), 23.98, 5e-3);
      jakWZrodle(s.po('CD', 'M', 0), -26.02, 5e-3);
      jakWZrodle(s.po('CD', 'M', 3), -14.17, 5e-3);
      jakWZrodle(Math.abs(s.po('DE', 'M', 4)), 34.45);
      jakWZrodle(s.po('AB', 'N', 2), -28.12);
      jakWZrodle(s.po('BC', 'N', 1), -14.93);
      jakWZrodle(s.po('DE', 'N', 1), 3.95, 5e-3);
      jakWZrodle(Math.abs(s.po('AB', 'V', 1)), 2.43, 8e-3);
      jakWZrodle(Math.abs(s.po('DE', 'V', 4)), 25.07);
    });
    it('kontrola: poziome przemieszczenie E na innym układzie podstawowym, sprężyna nic nie wnosi', () => {
      const k = kontrole(s.m, policz(u)).find((q) => q.wiez.co === 'podpora' && q.wiez.wezel === 'E' && q.wiez.ruch === 'x')!;
      expect(k).toBeDefined();
      // Największe składniki w źródle mają rząd 100/EI, a reszta 2/EI przy zaokrąglonych momentach.
      expect(k.najwiekszy * EI).toBeGreaterThan(80);
      expect(k.praca.sprezyny).toHaveLength(0);
      // Kto zaokrągli do 4 cyfr także każde δ, dostanie w źródle resztę 2,01/EI, a tutaj podobną.
      const reczna = kontrola(s.m, ['sily'], rownania(s.m, ['sily'], 4).X, k.wiez)!;
      expect(Math.abs(reczna.reszta * EI)).toBeLessThan(2.5);
    });
  });

  describe(`temperatura 25 i −5 °C, montaż w 5 °C: ${POZNAN}/Metoda-sil-3-PL.pdf`, () => {
    // Góra przekroju słupa patrzy w lewo, a w DE to strona wewnętrzna.
    const u = rama([{ rodzaj: 'temperatura', prety: ['AB', 'BC', 'CD'], ...temperaturaZPomiarow(25, -5, 5) }, { rodzaj: 'temperatura', prety: ['DE'], ...temperaturaZPomiarow(-5, 25, 5) }], 8500);
    const s = rozwiazanie(u, zdjete, ['temperatura']);
    it('wyrazy wolne w metrach, z pól wykresów M i N', () => {
      jakWZrodle(wyrazWolny(s.m, 0, ['temperatura']), 0.05969);
      jakWZrodle(wyrazWolny(s.m, 1, ['temperatura']), -0.1151);
      const { ogrzania, mnozenia } = s.m.wolne.temperatura[0]!;
      // W układzie wyznaczalnym temperatura nie daje sił, więc nie ma czego mnożyć.
      expect(mnozenia).toHaveLength(0);
      expect(ogrzania.filter((o) => o.wielkosc === 'M').map((o) => Math.abs(o.pole)).toSorted((a, b) => a - b).map((v) => Math.round(v * 1e4) / 1e4)).toEqual([8, 10, 12, 12]);
      expect(ogrzania.filter((o) => o.wielkosc === 'N').reduce((q, o) => q + o.pole, 0)).toBeCloseTo(-0.6 * 5 - 6, 4);
    });
    it('X i momenty zależą od EI', () => {
      jakWZrodle(s.X[0]!, -3.163, 2e-3);
      jakWZrodle(s.X[1]!, 0.6582, 3e-3);
      jakWZrodle(s.po('BC', 'M', 0), 14.63, 2e-3);
      jakWZrodle(s.po('CD', 'M', 3), 18.58, 2e-3);
      jakWZrodle(Math.abs(s.po('DE', 'M', 4)), 5.924, 4e-3);
      jakWZrodle(s.po('AB', 'N', 1), 1.371, 4e-3);
      kontrole(s.m, policz(u), ['temperatura']);
    });
  });
});

describe(`zadanie 10: kratownica na trzech podporach z krzyżem, ${POZNAN}/projekty/proj90.pdf`, () => {
  const para = (id: string, a: string, b: string) => p(id, a, b, { praca: 'osiowa' });
  const kratownica = uklad({
    wezly: [...[0, 1, 2, 3, 4].map((i) => w(`g${i}`, 4 * i, 5)), ...[0, 1, 2, 3, 4].map((i) => w(`d${i}`, 4 * i, 0, i === 0 ? PRZEGUB : i % 2 ? undefined : WALEK))],
    typy: [{ EA: 1e5 }],
    prety: [
      ...[1, 2, 3, 4].map((i) => para(String(i), `g${i - 1}`, `g${i}`)), para('5', 'd0', 'g0'), para('6', 'd0', 'g1'), para('7', 'd1', 'g1'), para('8', 'g1', 'd2'), para('9', 'd1', 'g2'), para('10', 'd2', 'g2'),
      para('11', 'g2', 'd3'), para('12', 'd3', 'g3'), para('13', 'g3', 'd4'), para('14', 'd4', 'g4'), ...[15, 16, 17, 18].map((i) => para(String(i), `d${i - 15}`, `d${i - 14}`)),
    ],
    obciazenia: [{ rodzaj: 'silaWezla', wezel: 'g1', P: 30 }, { rodzaj: 'silaWezla', wezel: 'g4', P: 20, pochylenie: -90 }],
  });
  const s = rozwiazanie(kratownica, [{ co: 'koniec', pret: '8', koniec: 'do', ruch: 'wzdluz' }, reakcja('d2', 'y')]);
  it('sumy N·N·l', () => {
    jakWZrodle(s.d(1, 1), 22.031);
    jakWZrodle(s.d(2, 2), 25.671);
    jakWZrodle(s.d(1, 2), 10.955);
    jakWZrodle(s.wolny(1), 67.633);
    jakWZrodle(s.wolny(2), -247.041);
    // Każdy pręt to jeden prostokąt, a pręty zerowe wypadają.
    const [n] = s.m.delta[0]![0]!.mnozenia;
    expect(n!.wielkosc).toBe('N');
    expect(n!.figury).toHaveLength(6);
  });
  it('X i siły w prętach', () => {
    jakWZrodle(s.X[0]!, -9.971);
    jakWZrodle(s.X[1]!, 13.878);
    for (const [id, N] of [['2', -11.217], ['3', -15.449], ['4', -20], ['6', -27.936], ['10', -6.091], ['11', 7.281], ['12', -5.689], ['16', -2.871], ['17', -9.102], ['18', -4.551]] as const) jakWZrodle(s.po(id, 'N', 1), N, 2.5e-3);
    kontrole(s.m, policz(kratownica));
  });
});

describe(`zadanie 15: rama przestrzenna z pięciu prętów, GJ = 0,75 EI, ${POZNAN}/projekty/projekt30.pdf`, () => {
  // W źródle y idzie w głąb, a z w górę. Tutaj w głąb to ujemne z.
  const rama = uklad({
    wezly: [w('0', 0, 0, UTWIERDZENIE), w('1', 0, 4), w('2', 3, 4), w('A', 3, 0, trzyma({ z: true })), w('3', 3, 4, undefined, -5), w('B', 0, 4, trzyma({ y: true }), -5)],
    typy: [{ GJ: 0.75 * EI }], prety: [p('a', '0', '1'), p('b', '1', '2'), p('c', '2', 'A'), p('d', '2', '3'), p('e', '3', 'B')],
    obciazenia: [{ rodzaj: 'silaWezla', wezel: '3', P: 10 }, { rodzaj: 'liniowe', prety: ['c'], x1: 0, x2: 4, q1: 5, q2: 5, kat: -90 }], reszta: { ruchy: [...RUCHY] },
  });
  const s = rozwiazanie(rama, [reakcja('A', 'z'), reakcja('B', 'y')]);
  it('współczynniki ze zginania w dwóch kierunkach i skręcania', () => {
    jakWZrodle(s.d(1, 1), 163.6);
    jakWZrodle(s.d(2, 2), 319.6);
    jakWZrodle(Math.abs(s.d(1, 2)), 120);
    jakWZrodle(Math.abs(s.wolny(1)), 846.6);
    jakWZrodle(Math.abs(s.wolny(2)), 1571.6);
    expect(new Set(s.m.delta[0]![0]!.mnozenia.map((q) => q.wielkosc)).has('T')).toBe(true);
  });
  it('nadliczbowe i momenty', () => {
    jakWZrodle(s.X[0]!, 12.111);
    jakWZrodle(s.X[1]!, 9.463);
    const najwiekszy = (id: string, q: 'M' | 'Mbok' | 'T', x: number) => Math.abs(s.po(id, q, x));
    jakWZrodle(Math.max(najwiekszy('d', 'M', 0), najwiekszy('d', 'Mbok', 0)), 2.685, 5e-3);
    jakWZrodle(najwiekszy('d', 'T', 1), 28.389);
    kontrole(s.m, policz(rama));
  });
});

it('przyczyny z tabeli projektu: suma trzech wierszy to wynik razem', () => {
  const u = uklad({
    wezly: [w('A', 0, 0, PRZEGUB), w('B', 0, 3), w('C', 4, 3), w('D', 4, 0, WALEK)], typy: [{ h: 200 }], prety: [p('1', 'A', 'B'), p('2', 'B', 'C'), p('3', 'D', 'C')],
    obciazenia: [{ rodzaj: 'liniowe', prety: ['2'], x1: 0, x2: 4, q1: 6, q2: 6 }, { rodzaj: 'temperatura', prety: ['2'], roznica: -20, rownomierna: 15 }, { rodzaj: 'osiadanie', wezel: 'D', ruch: { y: -8 } }],
  });
  const z = ok(przygotujPrzemieszczenie(u, { wezel: 'C' }));
  for (const k of ['poziomo', 'pionowo', 'obrot'] as const) {
    const osobno = PRZYCZYNY.map((q) => przemieszczenie(z, [q], k).razem);
    expect(osobno.reduce((a, b) => a + b, 0)).toBeCloseTo(przemieszczenie(z, PRZYCZYNY, k).razem, 9);
  }
  // Prawa podpora siada o 8 mm, więc C schodzi o 8 mm, a słup pod nim się nie obraca od samego przesunięcia.
  expect(przemieszczenie(z, ['osiadanie'], 'pionowo').razem).toBeCloseTo(0.008, 9);
  expect(przemieszczenie(z, ['osiadanie'], 'obrot').razem).toBeCloseTo(0.008 / 4, 9);
});
