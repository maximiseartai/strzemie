import { PROFILE, wskaznikPlastyczny } from '@strzemie/silnik';
import { policzUklad, ramaWKombinacjach, stanTeraz, type Uklad } from '@strzemie/uklady';
import { describe, expect, it } from 'vitest';
import { losowaRama, wypisz } from '../../uklady/testy/losowa-rama.ts';
import { p, policz, PRZEGUB, uklad, UTWIERDZENIE, w, type Obc } from '../../uklady/testy/pomoc.ts';
import { jednoObciazenie, momentWMiejscu, nosnoscRamy, nosnoscStatyczna, przygotujNosnosc, stalaNosnosc, type NosnoscRamy } from '../src/index.ts';

const KSIAZKA = 'A. Gawęcki, Mechanika materiałów i konstrukcji prętowych, https://wilit.put.poznan.pl/node/3904, rozdział 18';

function zniszczona(u: Uklad, M: readonly number[]): NosnoscRamy {
  const n = nosnoscRamy(policz(u), M.map((v) => stalaNosnosc(v)));

  if (!n.ok) throw new Error(n.powod);

  return n.wynik;
}

const przeguby = ({ mechanizm, zadanie: { uklad: u } }: NosnoscRamy): string[] => mechanizm.przeguby.map((q) => `${u.prety[q.pret]!.id} ${q.x.toFixed(2)}`).toSorted();

describe(KSIAZKA, () => {
  it('s. 45, belka utwierdzona i podparta pod q: 11,66 M/l² i przegub 0,414 l od podpory', () => {
    const n = zniszczona(uklad({
      wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 1, 0, PRZEGUB)], prety: [p('AB', 'A', 'B')], obciazenia: [{ rodzaj: 'liniowe', prety: ['AB'], x1: 0, x2: 1, q1: 1, q2: 1 }],
    }), [1]);

    expect(n.mnoznik).toBeCloseTo(6 + 4 * Math.SQRT2, 6);
    expect(n.nazwa).toEqual({ rodzaj: 'belkowy', prety: ['AB'] });
  });

  it('s. 47 i 48, rama dwunawowa: P = 4,40 M/l, przeguby w sześciu miejscach, momenty 0,6 i 1,6 w pozostałych dwóch', () => {
    const n = zniszczona(uklad({
      wezly: [w('A', 0, 1 / 3, UTWIERDZENIE), w('B', 0, 1), w('C', 1, 1), w('D', 1, 0, PRZEGUB), w('E', 2, 1), w('F', 2, 0, UTWIERDZENIE)],
      prety: [p('AB', 'A', 'B'), p('BC', 'B', 'C'), p('DC', 'D', 'C'), p('CE', 'C', 'E'), p('FE', 'F', 'E')],
      obciazenia: [{ rodzaj: 'silaWezla', wezel: 'B', P: 1, pochylenie: 90 }, { rodzaj: 'sila', prety: ['CE'], x: 0.5, P: 3 }],
    }), [1, 1, 1, 2, 1]);

    const M = (pret: number, x: number) => Math.abs(momentWMiejscu(n.rozklad.rachunek.wynik, n.rozklad.rachunek.stan, { pret, x }));

    expect(n.mnoznik).toBeCloseTo(4.4, 6);
    expect(n.nazwa).toEqual({ rodzaj: 'zlozony', prety: ['AB', 'DC', 'FE'] });
    expect(n.mechanizm.przeguby).toHaveLength(6);
    expect(M(2, 1)).toBeCloseTo(0.6, 5);
    expect(M(3, 0)).toBeCloseTo(1.6, 5);
  });

  it('s. 51, rama portalowa: mnożnik 3,5, przeguby pod siłą, w narożu i w utwierdzeniu', () => {
    const n = zniszczona(uklad({
      wezly: [w('A', 0, 0, PRZEGUB), w('B', 0, 1), w('C', 2, 1), w('D', 2, 0, UTWIERDZENIE)], prety: [p('AB', 'A', 'B'), p('BC', 'B', 'C'), p('DC', 'D', 'C')],
      obciazenia: [{ rodzaj: 'silaWezla', wezel: 'B', P: 1, pochylenie: 90 }, { rodzaj: 'sila', prety: ['BC'], x: 1, P: 1 }],
    }), [2, 2, 1]);

    expect(n.mnoznik).toBeCloseTo(3.5, 6);
    expect(n.nazwa.rodzaj).toBe('zlozony');
    expect(przeguby(n)).toEqual(['BC 1.00', 'DC 0.00', 'DC 1.00']);
  });
});

const portal = (obciazenia: Obc[]): Uklad => uklad({ wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 0, 4), w('C', 6, 4), w('D', 6, 0, UTWIERDZENIE)], prety: [p('AB', 'A', 'B'), p('BC', 'B', 'C'), p('DC', 'D', 'C')], obciazenia });

const HV = (H: number, V: number): Uklad => portal([{ rodzaj: 'silaWezla', wezel: 'B', P: H, pochylenie: 90 }, { rodzaj: 'sila', prety: ['BC'], x: 3, P: V }]);

describe('nazwa mechanizmu', () => {
  it.each([
    [0.1, 1, 4 / 3, 'belkowy', ['BC']], [1, 0.2, 1, 'przechylowy', ['AB', 'DC']], [1, 1, 6 / 7, 'zlozony', ['AB', 'DC']],
  ] as const)('H = %d, V = %d: 8M/VL, 4M/HL albo 6M/(Hh + VL/2)', (H, V, mnoznik, rodzaj, prety) => {
    const n = zniszczona(HV(H, V), [1, 1, 1]);

    expect(n.mnoznik).toBeCloseTo(mnoznik, 6);
    expect(n.nazwa).toEqual({ rodzaj, prety: [...prety] });
  });

  it('siła w środku słupa daje mechanizm belkowy w słupie', () => {
    expect(zniszczona(portal([{ rodzaj: 'sila', prety: ['AB'], x: 2, P: 1, pochylenie: 90 }, { rodzaj: 'silaWezla', wezel: 'C', P: 0.5, pochylenie: -90 }]), [1, 5, 5]).nazwa).toEqual({ rodzaj: 'belkowy', prety: ['AB'] });
  });
});

describe('ciężar własny i kombinacje', () => {
  it('ciężar własny liczy się tak samo jak obciążenie położone ręką', () => {
    const przekroje: Uklad['przekroje'] = [{ id: '1', rodzaj: 'sztywnosc', EI: 10_000, ciezar: 2 }];
    const wlasny = uklad({ wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 5, 0, UTWIERDZENIE)], prety: [p('AB', 'A', 'B')], reszta: { przekroje, przypadki: [{ id: 'P', nazwa: 'P', dzialanie: 'G', ciezarWlasny: true }] } });

    expect(zniszczona(wlasny, [10]).mnoznik).toBeCloseTo((16 * 10) / (2 * 25), 6);
  });

  it('praca momentów sprężystych na mechanizmie równa się pracy obciążeń', () => {
    const u = HV(1, 1);
    const { mechanizm: m } = zniszczona(u, [1, 1, 1]);
    const wynik = policzUklad(u);

    if (!wynik.ok) throw new Error('Rama się nie policzyła.');

    expect(m.przeguby.reduce((s, q, i) => s + m.zalamania[i]! * momentWMiejscu(wynik, stanTeraz(wynik), q), 0)).toBeCloseTo(m.Lz, 6);
  });

  it.each([[21, 40, 250], [48, 25, 100], [54, 150, 250]] as const)('losowa rama %d, M słupa %d i rygla %d kNm: żadna kombinacja wypisana ręcznie nie daje mniej', (ziarno, slup, rygiel) => {
    const u = losowaRama(ziarno, {});
    const r = ramaWKombinacjach(u);

    if (!r.ok) throw new Error(u.nazwa);
    const M = u.prety.map((q) => stalaNosnosc(q.przekroj === 'slup' ? slup : rygiel));
    const nasza = nosnoscRamy(r, M);

    if (!nasza.ok) throw new Error(nasza.powod);
    const wynik = policz(u);

    const wszystkie = wypisz(u, ['EKSP1']).map(({ mnozniki }) => {
      const z = przygotujNosnosc(jednoObciazenie(wynik, u.przypadki.map((c) => mnozniki[c.id] ?? 0)), M);

      return z.ok ? nosnoscStatyczna(z.zadanie)?.mnoznik ?? Infinity : Infinity;
    });

    expect(u.prety).toHaveLength(3);
    expect(nasza.wynik.mnoznik / Math.min(...wszystkie)).toBeCloseTo(1, 5);
  });

  it('rama przestrzenna dostaje zdanie, a nie liczbę', () => {
    const { ruchy: _, ...przestrzenna } = HV(1, 1);
    const n = nosnoscRamy(policz(przestrzenna), [1, 1, 1].map((v) => stalaNosnosc(v)));

    expect(n.ok ? '' : n.powod).toContain('ramy płaskiej');
  });
});

describe('wskaźnik plastyczny dwuteownika', () => {
  it.each([['IPE 300', 628.4], ['IPE 200', 220.6], ['HEB 200', 642.5], ['HEA 300', 1383]] as const)('%s ma w tablicach %d cm³', (nazwa, wpl) => {
    expect(wskaznikPlastyczny(PROFILE.get(nazwa)!)! / wpl).toBeCloseTo(1, 2);
  });

  it('ceownik i rura nie dostają wzoru dwuteownika', () => {
    expect([PROFILE.get('C 200'), [...PROFILE.values()].find((q) => q.seria === 'RK')].map((q) => wskaznikPlastyczny(q!))).toEqual([null, null]);
  });
});
