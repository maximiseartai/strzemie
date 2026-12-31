import { nowyProjekt, PARAMETRY_PL } from '@strzemie/silnik';
import { describe, expect, it } from 'vitest';
import {
  policzSlupUkladu, potrzebaDrugiegoRzedu, powiekszeniePrzechylu, ramaWKombinacjach, statecznoscRamy, wyboczenie, type ElementSlup, type Policzony, type RamaWKombinacjach, type StatecznoscRamy, type Uklad,
} from '../src/index.ts';
import { oslabRygle } from '../src/dlugosc.ts';
import { losowaRama, wypisz } from './losowa-rama.ts';
import { EI, p, policz, PRZEGUB, uklad, UTWIERDZENIE, w } from './pomoc.ts';

const H = 4;

const B = 6;

const stoi = (rama: RamaWKombinacjach | Policzony): StatecznoscRamy => {
  const s = statecznoscRamy(rama);

  if (!s.ok) throw new Error(s.uwagi.map((u) => u.tresc).join(' '));

  return s.wynik;
};

const STAL = [{ id: 's', rodzaj: 'wlasny' as const, E: 210_000 }];

const cm4 = (sztywnosc: number): number => sztywnosc / (210e6 * 1e-8);

const portal = (stopa: typeof PRZEGUB, rygiel: number): Uklad => uklad({
  wezly: [w('A', 0, 0, stopa), w('B', B, 0, stopa), w('C', 0, H), w('D', B, H)],
  prety: [p('AC', 'A', 'C', { przekroj: 'slup', material: 's' }), p('BD', 'B', 'D', { przekroj: 'slup', material: 's' }), p('CD', 'C', 'D', { przekroj: 'rygiel', material: 's' })],
  obciazenia: [{ rodzaj: 'silaWezla', wezel: 'C', P: 100 }, { rodzaj: 'silaWezla', wezel: 'D', P: 100 }],
  reszta: { materialy: STAL, przekroje: [{ id: 'slup', rodzaj: 'wlasny', A: 1e6, I: cm4(EI) }, { id: 'rygiel', rodzaj: 'wlasny', A: 1e6, I: cm4(rygiel) }] },
});

function pierwiastek(f: (x: number) => number, a0: number, b0: number): number {
  let [a, b] = [a0, b0];

  for (let i = 0; i < 80; i++) {
    const s = (a + b) / 2;

    if (f(s) > 0) b = s;
    else a = s;
  }

  return (a + b) / 2;
}

describe('siła krytyczna ramy portalowej i długości słupów', () => {
  it.each([0.5, 1, 4])('stopy przegubowe, rygiel %d razy sztywniejszy: kH·tg(kH) = 6·(EI_r/B)/(EI_s/H)', (razy) => {
    const { mnoznik, sciskane } = stoi(policz(portal(PRZEGUB, razy * EI)));
    const kH = pierwiastek((x) => x * Math.tan(x) - (6 * razy * H) / B, 1e-6, Math.PI / 2 - 1e-9);
    const slupy = sciskane.filter((s) => s.slup);

    expect((mnoznik * 100) / ((kH ** 2 * EI) / H ** 2)).toBeCloseTo(1, 4);
    expect(slupy.map((s) => s.prety)).toEqual([['AC'], ['BD']]);

    for (const s of slupy) {
      expect(s.l0 / ((Math.PI * H) / kH)).toBeCloseTo(1, 4);
      expect(s.decyduje).toBe(true);
    }
  });

  it('rygiel bardzo sztywny: 2H przy przegubach i H przy utwierdzeniu', () => {
    expect(stoi(policz(portal(PRZEGUB, 1e6 * EI))).sciskane[0]!.l0).toBeCloseTo(2 * H, 3);
    expect(stoi(policz(portal(UTWIERDZENIE, 1e6 * EI))).sciskane[0]!.l0).toBeCloseTo(H, 3);
  });

  it('słup prawie nieściskany dostaje długość za dużą i jest tak oznaczony', () => {
    const u = portal(UTWIERDZENIE, EI);
    const { sciskane } = stoi(policz({ ...u, obciazenia: u.obciazenia.map((o) => (o.id === 'o2' && o.rodzaj === 'silaWezla' ? { ...o, P: 5 } : o)) }));

    expect(sciskane.filter((s) => s.slup).map((s) => [s.prety[0], s.decyduje])).toEqual([['AC', true], ['BD', false]]);
  });

  it('sam wiatr w górę niczego nie ściska, więc zamiast liczby jest zdanie', () => {
    const u = portal(UTWIERDZENIE, EI);
    const s = statecznoscRamy(policz({ ...u, obciazenia: u.obciazenia.map((o) => (o.rodzaj === 'silaWezla' ? { ...o, P: -o.P } : o)) }));

    expect(s.ok ? '' : s.uwagi[0]!.tresc).toMatch(/nie wyboczy\.$/);
  });
});

describe('najgorsza kombinacja', () => {
  it('żadna kombinacja wypisana ręcznie nie daje mniejszego mnożnika', () => {
    const male = Array.from({ length: 60 }, (_, i) => losowaRama(i + 1, {})).filter((u) => u.prety.length === 3).slice(0, 4);

    expect(male).toHaveLength(4);

    for (const u of male) {
      const r = ramaWKombinacjach(u);

      if (!r.ok) throw new Error(u.nazwa);
      const nasza = stoi(r).mnoznik;
      const wynik = policz(u);
      const oslabiony = { ...wynik, model: oslabRygle(wynik.model, 0.5) };
      const wszystkie = wypisz({ ...u }, ['EKSP1']).map(({ mnozniki }) => wyboczenie(oslabiony, u.przypadki.map((c) => mnozniki[c.id] ?? 0), { elementy: [], postac: false }).mnoznik ?? Infinity);

      expect(nasza / Math.min(...wszystkie), u.nazwa).toBeCloseTo(1, 6);
    }
  });
});

const { srodowisko: { wiekObciazenia: _, ...srodowisko } } = nowyProjekt();

const jakoSlup = (id: string): ElementSlup => ({
  id: 'S', rodzaj: 'slup', prety: [id], stalPodluzna: 'B500SP', stalStrzemion: 'B500SP', srodowisko, parametry: PARAMETRY_PL,
  zbrojenie: {
    otulina: 30, strzemiona: { srednica: 8, rozstaw: 300, rozstawPrzyKoncach: 180, spinki: false },
    prety: { uklad: 'boki', dol: { liczba: 3, srednica: 20 }, gora: { liczba: 3, srednica: 20 }, przod: { liczba: 0, srednica: 20 }, tyl: { liczba: 0, srednica: 20 } },
  },
});

describe('ta sama stateczność co w widoku słupa', () => {
  it('mnożnik ramy nie jest większy od żadnego, który widzi jej słup, a najbliższy różni się o mniej niż 10%', () => {
    for (let ziarno = 1; ziarno <= 6; ziarno++) {
      const u = losowaRama(ziarno, {});
      const r = ramaWKombinacjach(u);

      if (!r.ok) throw new Error(u.nazwa);
      const nasza = stoi(r).mnoznik;

      const slupow = u.prety.filter((q) => q.przekroj === 'slup').map((q) => {
        const s = policzSlupUkladu({ ...u, elementy: [jakoSlup(q.id)] }, 'S');

        if (!s.ok) throw new Error(s.uwagi[0]!.tresc);

        return s.dlugosci.pion.silaKrytyczna!.mnoznik;
      });

      expect(nasza / Math.min(...slupow), u.nazwa).toBeLessThan(1 + 1e-9);
      expect(nasza / Math.min(...slupow), u.nazwa).toBeGreaterThan(0.9);
    }
  });
});

describe('czy trzeba liczyć drugi rząd', () => {
  it.each([
    [0.9, false, 'wyboczona'], [2.5, false, 'dokladny'], [5, false, 'zwiekszenie'], [10, false, 'pomijalny'], [10, true, 'zwiekszenie'], [11.1, true, 'pomijalny'],
  ] as const)('mnożnik %d, żelbet: %s', (mnoznik, zelbet, potrzeba) => {
    expect(potrzebaDrugiegoRzedu(mnoznik, zelbet)).toBe(potrzeba);
  });

  it('zwiększenie 1/(1 − 1/α), 5.2.2(5)B', () => {
    expect(powiekszeniePrzechylu(5)).toBeCloseTo(1.25, 12);
    expect(powiekszeniePrzechylu(1)).toBeNull();
  });
});
