import { wymagane } from '@strzemie/silnik/wspolne';
import { describe, expect, it } from 'vitest';
import { policzKonstrukcje, przedzialyPreta, wartosc, wstawWezel, type Policzony, type Uklad } from '../src/index.ts';
import { losowe, p, PRZEGUB, trzyma, uklad, UTWIERDZENIE, w, WALEK, type Obc } from './pomoc.ts';

function policz(u: Uklad): Policzony {
  const wynik = policzKonstrukcje(u);

  if (!wynik.ok) throw new Error(wynik.uwagi.map((q) => q.tresc).join(' '));

  return wynik;
}

const SILY = ['N', 'V', 'M', 'T', 'Vbok', 'Mbok'] as const;

const wykres = (wynik: Policzony, pret: string): number[] => {
  const nr = wymagane(wynik.model.numerPreta.get(pret), pret);

  return SILY.flatMap((s) => przedzialyPreta(wynik, wymagane(wynik.stany[0], 'stan'), nr, s).flatMap(({ od, do: dokad, a }) => [0, 0.5, 1].map((t) => wartosc(a, t * (dokad - od)))));
};

function rama(ziarno: number): Uklad {
  const r = losowe(ziarno);
  const [H, L] = [r.miedzy(3, 5), r.miedzy(4, 8)];

  const obciazenia: Obc[] = [
    { rodzaj: 'liniowe', prety: ['BC'], x1: 0, x2: L, q1: 20, q2: 20, mimosrod: r.miedzy(50, 300) },
    { rodzaj: 'liniowe', prety: ['AB'], x1: 0, x2: H, q1: r.miedzy(1, 4), q2: 2, kat: 90 },
    { rodzaj: 'skrecajacy', prety: ['BC'], x: r.miedzy(1, 3), T: r.miedzy(5, 20) },
    { rodzaj: 'sila', prety: ['CD'], x: 1, P: r.miedzy(5, 15), kat: 90 },
    { rodzaj: 'liniowe', prety: ['BC'], x1: 0, x2: L, q1: 3, q2: 3, kat: 90 },
  ];

  return uklad({
    wezly: [w('A', 0, 0, r.los() < 0.5 ? UTWIERDZENIE : PRZEGUB), w('B', 0, H), w('C', L, H), w('D', L, 0, UTWIERDZENIE)],
    typy: [{ EI: 30_000, EIbok: 12_000, GJ: 9000, EA: 4e6 }, { EI: 60_000, EIbok: 15_000, GJ: 14_000, EA: 5e6 }],
    prety: [p('AB', 'A', 'B'), p('BC', 'B', 'C', { przekroj: '2' }), p('CD', 'C', 'D')], obciazenia,
  });
}

function wPrzestrzeniTrzymanaZBoku(u: Uklad): Uklad {
  const { ruchy: _, ...reszta } = u;

  return { ...reszta, wezly: u.wezly.map((q) => ({ ...q, podpora: { wiezy: { ...trzyma({}).wiezy, ...q.podpora?.wiezy, z: 'zablokowany' } } })) };
}

const naKoncu = (wynik: Policzony, wezel: string): number => wymagane(wynik.stany[0], 'stan').ruch[6 * wymagane(wynik.model.numerWezla.get(wezel), wezel) + 4] ?? NaN;

it('węzeł wstawiony w prosty pręt nie staje się podporą boczną', () => {
  const u = rama(3);
  const zWezlem = wstawWezel(u, 'BC', 2, 'S');
  const [bez, z] = [policz(u), policz(zWezlem)];

  expect(Math.abs(naKoncu(bez, 'B'))).toBeGreaterThan(1e-6);
  expect(naKoncu(z, 'B') / naKoncu(bez, 'B')).toBeCloseTo(1, 6);
});

it('siła w bok w narożu idzie wprost w to, co je trzyma, a w prętach nic nie zmienia', () => {
  const u = rama(2);
  const bez = { ...u, obciazenia: u.obciazenia.filter((o) => 'prety' in o && o.id === 'o1') };
  const zSila: Uklad = { ...bez, obciazenia: [...bez.obciazenia, { id: 'z', przypadek: 'P', rodzaj: 'silaWezla', wezel: 'B', P: 25, kat: 90 }] };
  const [przed, po] = [policz(bez), policz(zSila)];

  expect(po.obciazenia.pominiete).toEqual([]);

  for (const id of ['AB', 'BC', 'CD']) expect(Math.max(...wykres(po, id).map((v, i) => Math.abs(v - wymagane(wykres(przed, id)[i], 'siła'))))).toBeLessThan(1e-6);
});

it('belka na podporach, które w rysunku płaskim nic nie mówią o skręcaniu, jest na nich trzymana przed obrotem', () => {
  const belka = uklad({ wezly: [w('A', 0, 0, PRZEGUB), w('B', 6, 0, WALEK)], typy: [{ EI: 60_000, EIbok: 15_000, GJ: 14_000, EA: 5e6 }], prety: [p('AB', 'A', 'B')], obciazenia: [{ rodzaj: 'skrecajacy', prety: ['AB'], x: 2, T: 12 }] });
  const T = wykres(policz(belka), 'AB').slice(18, 24);

  expect(Math.max(...T)).toBeCloseTo(8, 6);
  expect(Math.min(...T)).toBeCloseTo(-4, 6);
});

describe('rama płaska obciążona w bok, skręcana i ze stropem na mimośrodzie', () => {
  it.each([1, 2, 3, 4, 5, 6])('siły są takie, jak w ramie przestrzennej, której węzły coś trzyma w bok, rama %i', (ziarno) => {
    const u = rama(ziarno);
    const [plaska, przestrzenna] = [policz(u), policz(wPrzestrzeniTrzymanaZBoku(u))];

    expect(plaska.obciazenia.pominiete).toEqual([]);
    expect(plaska.uwagi.map((q) => q.tresc)).toEqual([expect.stringContaining('przy węzłach, które coś trzyma w bok')]);
    expect(plaska.wyznaczalnosc.stopien).toBe(policz({ ...u, obciazenia: [] }).wyznaczalnosc.stopien);

    for (const id of ['AB', 'BC', 'CD']) {
      const [a, b] = [wykres(plaska, id), wykres(przestrzenna, id)];

      expect(Math.max(...a.map((v, i) => Math.abs(v - wymagane(b[i], 'siła'))))).toBeLessThan(1e-6 * Math.max(...b.map(Math.abs)));
    }

    expect(Math.max(...wykres(plaska, 'AB').slice(-6).map(Math.abs))).toBeGreaterThan(0.5);
  });

  it('bez takich obciążeń rama zostaje płaska', () => {
    const u = rama(1);

    expect(policz({ ...u, obciazenia: [] }).model.ruchy).toEqual([true, true, false, false, false, true]);
  });
});
