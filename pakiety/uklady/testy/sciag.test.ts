import { describe, expect, it } from 'vitest';
import { drugiRzad, policzUklad, rozdzialSilyKrytycznej, skrajne, wstawWezel, wyboczenie, zbudujGotowy, zUklad, type Policzony, type Pret, type Uklad } from '../src/index.ts';
import { pierwszyZanik } from '../src/statyka/wyboczenie.ts';
import { losowaRama } from './losowa-rama.ts';
import { HAK, losowe, p, policz, trzyma, uklad, w } from './pomoc.ts';

const E = 210_000;

const SCIAGI = { '⌀20': [3.14, 0.785], '⌀30': [7.07, 3.98], 'IPE 100': [10.3, 15.9], 'IPE 200': [28.5, 142] } as const;

type NazwaSciagu = keyof typeof SCIAGI;

const NAZWY = Object.keys(SCIAGI) as NazwaSciagu[];

const EIsciagu = (nazwa: NazwaSciagu): number => E * 1e3 * SCIAGI[nazwa][1] * 1e-8;

const alfa = (wynik: Policzony, mnozniki?: readonly number[]): number => wyboczenie(wynik, mnozniki, { elementy: [], postac: false }).mnoznik!;

const EI_SLUPA = 10_000;

const [H, L] = [4, 12];

interface Podparcie {
  nazwa: NazwaSciagu;
  sciska: number;
  ciagnie: number;
  przegub?: boolean;
}

const slupZeSciagiem = ({ nazwa, sciska, ciagnie, przegub = false }: Podparcie): Uklad => uklad({
  wezly: [w('A', 0, 0, trzyma({ x: true, y: true })), w('B', 0, H, trzyma({ x: true })), w('C', L, H, trzyma({ y: true }))],
  prety: [p('słup', 'A', 'B'), p('ściąg', 'B', 'C', { przekroj: '2', ...(przegub && { koniecOd: HAK }) })],
  typy: [{ EI: EI_SLUPA }, { EI: EIsciagu(nazwa) }],
  obciazenia: [{ rodzaj: 'silaWezla', wezel: 'B', P: sciska }, { rodzaj: 'silaWezla', wezel: 'C', P: ciagnie, pochylenie: 90 }],
});

function obrotKonca(N: number, dlugosc: number, EI: number): number {
  const v = dlugosc * Math.sqrt(Math.abs(N) / EI);

  if (N < 0) return (Math.abs(N) * dlugosc * Math.tan(v)) / (Math.tan(v) - v);
  const t = Math.tanh(v);

  return (N * dlugosc * t) / (v - t);
}

function pierwszeZero(f: (x: number) => number, od: number, dokad: number): number {
  let [a, b] = [od, dokad];

  for (let i = 0; i < 200; i++) {
    const s = (a + b) / 2;

    if (f(s) > 0) a = s;
    else b = s;
  }

  return (a + b) / 2;
}

const TAN = 4.493409457909064;

const eulera = (N: number, dlugosc: number, EI: number, v = Math.PI): number => (v ** 2 * EI) / (N * dlugosc ** 2);

const podzielony = (u: Uklad, ktore: readonly Pret[], ile: number): Uklad => ktore.reduce((v, pret) => {
  const [a, b] = [pret.od, pret.do].map((id) => u.wezly.find((q) => q.id === id)!);
  const dlugosc = Math.hypot(b!.x - a!.x, b!.y - a!.y);

  return Array.from({ length: ile - 1 }, (_, i) => ile - 1 - i).reduce((q, i) => wstawWezel(q, pret.id, (dlugosc * i) / ile, `${pret.id}/${i}`), v);
}, u);

function zeSciagiem(rama: Uklad, [od, dokad]: readonly [string, string], nazwa: NazwaSciagu, zmiany: Partial<Pret> = {}): Uklad {
  const [A, I] = SCIAGI[nazwa];

  return zUklad.parse({
    ...rama, materialy: [...rama.materialy, { id: 'stal', rodzaj: 'wlasny', E }], przekroje: [...rama.przekroje, { id: 'ściąg', rodzaj: 'wlasny', A, I }],
    prety: [...rama.prety, { id: 'Ściąg', od, do: dokad, przekroj: 'ściąg', material: 'stal', ...zmiany }],
  });
}

describe('słup z zamocowanym w nim ściągiem, wzór zamknięty', () => {
  it.each(NAZWY.flatMap((nazwa) => [0.001, 1, 30, 1000].map((ile) => [nazwa, ile] as const)))('%s, rozciągany %s razy mocniej, niż słup jest ściskany', (nazwa, ile) => {
    const [P, T] = [50, 50 * ile];

    const wzor = pierwszeZero(
      (m) => obrotKonca(-m * P, H, EI_SLUPA) + obrotKonca(m * T, L, EIsciagu(nazwa)), eulera(P, H, EI_SLUPA) * (1 + 1e-12), eulera(P, H, EI_SLUPA, TAN) * (1 - 1e-12),
    );

    expect(alfa(policz(slupZeSciagiem({ nazwa, sciska: P, ciagnie: T }))) / wzor).toBeCloseTo(1, 6);
  });

  it.each(NAZWY)('%s na przegubie nie zmienia siły Eulera, choćby był naciągnięty jak struna', (nazwa) => {
    for (const T of [1, 100, 1e5]) expect(alfa(policz(slupZeSciagiem({ nazwa, sciska: 50, ciagnie: T, przegub: true }))) / eulera(50, H, EI_SLUPA)).toBeCloseTo(1, 6);
  });

  it.each(NAZWY)('%s ściskany wybacza się pierwszy, a słup go trzyma', (nazwa) => {
    const EI = EIsciagu(nazwa);

    for (const S of [10, 1000]) {
      const wzor = pierwszeZero((m) => obrotKonca(-m, H, EI_SLUPA) + obrotKonca(-m * S, L, EI), eulera(S, L, EI) * (1 + 1e-12), eulera(S, L, EI, TAN) * (1 - 1e-12));
      expect(alfa(policz(slupZeSciagiem({ nazwa, sciska: 1, ciagnie: -S }))) / wzor).toBeCloseTo(1, 6);
    }
  });
});

describe('rama portalowa ze ściągiem', () => {
  const rama = zbudujGotowy('ramaPortalowa');

  it.each(NAZWY.flatMap((nazwa) => ([1, -1] as const).map((znak) => [nazwa, znak] as const)))('%s, obciążenia razy %s: z prętami dzielonymi na 8 wychodzi to samo', (nazwa, znak) => {
    const cala = zeSciagiem(rama, ['A1', 'B1'], nazwa);
    const mnozniki = cala.przypadki.map(() => znak);
    const [a, b] = [cala, podzielony(cala, cala.prety, 8)].map((u) => alfa(policz(u), mnozniki));
    expect(a! / b!).toBeCloseTo(1, 6);
  });

  it.each(NAZWY)('%s na przegubach: dzielenie reszty ramy niczego nie zmienia', (nazwa) => {
    const cala = zeSciagiem(rama, ['A1', 'B1'], nazwa, { praca: 'osiowa' });
    const [a, b] = [cala, podzielony(cala, cala.prety.filter((q) => !q.praca), 8)].map((u) => alfa(policz(u)));
    expect(a! / b!).toBeCloseTo(1, 6);
  });

  it.each(NAZWY)('%s: macierz geometryczna z 16 elementami daje trochę więcej, nigdy mniej', (nazwa) => {
    const r = wyboczenie(policz(zeSciagiem(rama, ['A1', 'B1'], nazwa)), undefined, { elementy: [16], postac: false });
    expect(r.naZajeciach[0]!.mnoznik! / r.mnoznik!).toBeGreaterThan(1);
    expect(r.naZajeciach[0]!.mnoznik! / r.mnoznik!).toBeLessThan(1.02);
  });

  it('postać wyboczenia ma same liczby i największe przesunięcie 1', () => {
    for (const nazwa of NAZWY) {
      const { postac } = wyboczenie(policz(zeSciagiem(rama, ['A1', 'B1'], nazwa)), undefined, { elementy: [1] });
      expect(postac!.stan.W.every(Number.isFinite)).toBe(true);

      const najdalej = postac!.wynik.model.prety.map(({ nr }) => { const { min, max } = skrajne(postac!.wynik, postac!.stan, nr, 'w');

 return Math.max(-min.wartosc, max.wartosc); });

      expect(Math.max(...najdalej)).toBeGreaterThan(0.5);
      expect(Math.max(...najdalej)).toBeLessThan(1.0001);
    }
  });
});

describe('losowe ramy', () => {
  it('podział prętów na części nie zmienia mnożnika krytycznego', () => {
    let porownane = 0;

    for (let ziarno = 1; ziarno <= 40; ziarno++) {
      const r = losowe(ziarno * 613);
      const rama = losowaRama(ziarno);
      const poziom = r.z(['1', ...(rama.wezly.some((q) => q.id === 'A2') ? ['2'] : [])]);
      const cala = zeSciagiem(rama, [`A${poziom}`, `B${poziom}`], r.z(NAZWY));
      const mnozniki = cala.przypadki.map(() => r.z([1, 1, 0, 0.3, -1]));
      const [a, b] = [cala, podzielony(cala, cala.prety, r.z([2, 3, 5]))].map((u) => wyboczenie(policz(u), mnozniki, { elementy: [], postac: false }));

      if (a!.mnoznik === null || b!.mnoznik === null) {
        expect(a!.mnoznik, `rama ${ziarno}`).toBe(b!.mnoznik);
        continue;
      }

      porownane++;
      expect(Math.abs(a!.mnoznik / b!.mnoznik - 1), `rama ${ziarno}: ${a!.mnoznik} i ${b!.mnoznik}`).toBeLessThan(1e-5);
    }

    expect(porownane).toBeGreaterThan(30);
  });
});

describe('drugi rząd z naciągniętym ściągiem', () => {
  it.each(NAZWY)('%s pod obciążeniem poprzecznym: M = q/k²·(1 - 1/cosh(kL/2))', (nazwa) => {
    const q = 0.2;

    for (const T of [5, 60, 2000]) {
      const u = uklad({
        wezly: [w('A', 0, 0, trzyma({ x: true, y: true })), w('B', L, 0, trzyma({ y: true }))], prety: [p('ściąg', 'A', 'B')], typy: [{ EI: EIsciagu(nazwa) }],
        obciazenia: [{ rodzaj: 'silaWezla', wezel: 'B', P: T, pochylenie: 90 }, { rodzaj: 'liniowe', prety: ['ściąg'], x1: 0, x2: L, q1: q, q2: q }],
      });

      const d = drugiRzad(policz(u));

      if (!d.ok) throw new Error(d.uwagi[0]!.tresc);
      const k = Math.sqrt(T / EIsciagu(nazwa));
      const M = (q / k ** 2) * (1 - 1 / Math.cosh((k * L) / 2));
      const bezNaciagu = (q * L ** 2) / 8;
      expect(Math.abs(skrajne(d.wynik, d.stan, 0, 'M').max.wartosc - M) / bezNaciagu).toBeLessThan(1e-6);
      expect(skrajne(d.wynik, d.stan, 0, 'w').max.wartosc / ((bezNaciagu - M) / T)).toBeCloseTo(1, 5);
    }
  });

  it('w ramie ze ściągiem momenty są takie same z prętami dzielonymi na 8', () => {
    for (const nazwa of NAZWY) {
      const cala = zeSciagiem(zbudujGotowy('ramaPortalowa'), ['A1', 'B1'], nazwa);
      const drobna = podzielony(cala, cala.prety, 8);

      const [a, b] = [cala, drobna].map((u) => { const d = drugiRzad(policzUklad(u) as Policzony);

 if (!d.ok) throw new Error(d.uwagi[0]!.tresc);

 return d; });

      const naKoncu = (d: typeof a, wezel: string) => { const nr = d!.wynik.model.numerWezla.get(wezel)!;

 return d!.stan.ruch.subarray(6 * nr, 6 * nr + 6); };

      for (const wezel of ['A1', 'B1', 'K']) naKoncu(a, wezel).forEach((v, i) => expect(v, `${nazwa}, ${wezel}`).toBeCloseTo(naKoncu(b, wezel)[i]!, 9));
      expect(a!.krytyczny! / b!.krytyczny!).toBeCloseTo(1, 6);
    }
  });
});

const szukaj = (zanik: (mnoznik: number) => { ujemne: number; logarytm: number }, gora = 1) => {
  let ile = 0;

  const wynik = pierwszyZanik((m) => {
    ile++;

    if (ile > 500) throw new Error('Szukanie się nie kończy.');

    return zanik(m);
  }, gora, 1e9 * gora);

  return { wynik, ile };
};

describe('rachunek zawsze się kończy', () => {
  it.each([
    ['wyznacznik bez wartości', () => ({ ujemne: 0, logarytm: NaN }), 1],
    ['wyznacznik bez wartości za siłą krytyczną', (m: number) => (m > 0.4 ? { ujemne: 1, logarytm: NaN } : { ujemne: 0, logarytm: 1 }), 1],
    ['granica, która nie jest liczbą', () => ({ ujemne: 0, logarytm: 1 }), NaN],
    ['granica nieskończona', () => ({ ujemne: 0, logarytm: 1 }), Infinity],
  ])('%s', (_, zanik, gora) => {
    expect(szukaj(zanik, gora).wynik).toBe('nieDaSie');
  });

  it('gdy nic nie znika, oddaje null, a gdy wyznacznik kłamie, dochodzi połowieniem', () => {
    expect(szukaj(() => ({ ujemne: 0, logarytm: 1 })).wynik).toEqual({ mnoznik: null });
    const { wynik, ile } = szukaj((m) => (m >= 0.3 ? { ujemne: 1, logarytm: 1e6 } : { ujemne: 0, logarytm: -1e6 }));
    expect(wynik).not.toBe('nieDaSie');
    expect((wynik as { mnoznik: number }).mnoznik).toBeCloseTo(0.3, 9);
    expect(ile).toBeLessThan(200);
  });

  it('przy absurdalnych przekrojach oddaje liczbę albo zdanie', () => {
    const rama = zbudujGotowy('ramaPortalowa');

    for (const I of [1e-12, 1e-6, 1e-3, 1e8]) {
      for (const A of [1e-6, 1, 1e6]) {
        const cala = zeSciagiem(rama, ['A1', 'B1'], '⌀20');
        const wynik = policz({ ...cala, przekroje: cala.przekroje.map((s) => (s.id === 'ściąg' ? { id: s.id, rodzaj: 'wlasny', A, I } : s)) });
        const r = wyboczenie(wynik);

        if (r.mnoznik === null) expect(rozdzialSilyKrytycznej(wynik, r).uwaga).toContain('Sprawdź przekrój');
        else expect(r.mnoznik).toBeGreaterThan(0);
        const d = drugiRzad(wynik);
        expect(d.ok ? d.kroki.length : d.uwagi.length).toBeGreaterThan(0);
      }
    }
  });
});
