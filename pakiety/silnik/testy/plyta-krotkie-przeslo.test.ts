import { assert, describe, expect, it } from 'vitest';
import { analizujPlyte, nowaPlyta, sladPlyty, wymiarujPlyte, type Plyta, type Sprawdzenie } from '../src/index.ts';
import { ramieTarczy, type Uklad } from '../src/plyta/krotkie-przeslo.ts';
import { losowe, przegubowe } from './pomoc.ts';

interface Dane {
  readonly przesla: readonly number[];
  readonly h: number;
  readonly q: number;
  readonly podpora?: number;
}

function plyta({ przesla, h, q, podpora = 200 }: Dane): Plyta {
  const osie = [0, ...przesla.map((_, i) => przesla.slice(0, i + 1).reduce((s, l) => s + l, 0))];
  const L = przesla.reduce((s, l) => s + l, 0);
  const n = nowaPlyta();

  return {
    ...n, grubosc: h, ciezarWlasny: false, belka: { dlugosc: L, podpory: przegubowe(osie, { szerokosc: podpora }) },
    obciazenia: [{ id: 'q', nazwa: 'q', dzialanie: 'G', rodzaj: 'liniowe', x1: 0, x2: L, q1: q, q2: q, mimosrod: 0 }],
    zbrojenie: { ...n.zbrojenie, otulina: 20, prety: (['dol', 'gora'] as const).map((polozenie) => ({ id: polozenie, polozenie, srednica: 10, rozstaw: 100, odX: 0, doX: L })) },
  };
}

function policz(p: Plyta) {
  const w = analizujPlyte(p);
  assert(w.ok, w.ok ? '' : w.uwagi[0]?.tresc);

  const jeden = (id: string): Sprawdzenie => {
    const s = w.analiza.sprawdzenia.find((q) => q.id === id);
    assert(s, `Nie ma warunku ${id}.`);

    return s;
  };

  return { w, jeden, wynik: (id: string, symbol: string): number => sladPlyty(w, id).find((k) => k.symbol === symbol)?.wynik ?? Number.NaN };
}

const GAMMA_G = 1.35;

const [FYD, FCD, AS] = [500 / 1.15, 30 / 1.4, (Math.PI * 10 ** 2 * 1000) / (4 * 100)];

describe('ramię sił w belce-ścianie, DAfStb zeszyt 240', () => {
  it.each([
    ['jedno', 1, 0.6], ['jedno', 0.5, 0.75], ['skrajne', 1, 0.45], ['skrajne', 0.4, 0.75], ['srodkowe', 1, 0.4], ['srodkowe', 0.4, 0.7], ['wspornik', 1, 0.75], ['wspornik', 2, 0.425],
  ] as const)('%s, h/L = %d: z = %d·h', (uklad, hDoL, zDoH) => { expect(ramieTarczy({ h: 1000, L: 1000 / hDoL, uklad })).toBeCloseTo(1000 * zDoH, 9); });

  it('nie skacze na granicach wzorów, a z wydłużaniem przęsła rośnie', () => {
    for (const uklad of ['jedno', 'skrajne', 'srodkowe', 'wspornik'] as const satisfies readonly Uklad[]) {
      const z = Array.from({ length: 291 }, (_, i) => ramieTarczy({ h: 1000, L: 100 + 10 * i, uklad }));

      for (const [i, v] of z.slice(1).entries()) {
        expect(v - (z[i] ?? 0), uklad).toBeGreaterThan(0);
        expect(v - (z[i] ?? 0), uklad).toBeLessThan(10);
      }
    }
  });

  it('nie jest dłuższe niż z wzorów CEB-FIP, które podaje też CIRIA Guide 2, i różni się od nich najwyżej o 12%', () => {
    for (const lDoH of [1, 1.25, 1.5, 1.75, 2]) {
      const [jedno, ciagla] = [ramieTarczy({ h: 1, L: lDoH, uklad: 'jedno' }) / (0.2 * (lDoH + 2)), ramieTarczy({ h: 1, L: lDoH, uklad: 'skrajne' }) / (0.2 * (lDoH + 1.5))];

      for (const stosunek of [jedno, ciagla]) {
        expect(stosunek).toBeLessThanOrEqual(1.04);
        expect(stosunek).toBeGreaterThan(0.88);
      }
    }
  });

  it('daje ściąg z przykładu 6.8 w Eurocode 2 Worked Examples z dokładnością do 6%: 526 kN przy L = 5,4 m i h = 3 m', () => {
    const M = (300 * 5.4 ** 2) / 8;

    expect(Math.abs((1000 * M) / ramieTarczy({ h: 3000, L: 5400, uklad: 'jedno' }) / 526 - 1)).toBeLessThan(0.06);
  });
});

describe('krótkie przęsło płyty, 5.3.1(3)', () => {
  const [L, h, q] = [0.45, 200, 300];
  const { w, jeden, wynik } = policz(plyta({ przesla: [L], h, q }));
  const M = (GAMMA_G * q * L ** 2) / 8;
  const z = 0.3 * h * (3 - h / (1000 * L));

  it('ściąg, 6.5.3(1): moment przez ramię tarczy względem prętów', () => {
    expect(jeden('plyta-krotkiSciag').wartosc).toBeCloseTo((1000 * M) / z, 1);
    expect(jeden('plyta-krotkiSciag').granica).toBeCloseTo((AS * FYD) / 1000, 6);
  });

  it('krzyżulec, 6.5.2(2) (6.56) i rys. 6.23: szerokość podpory z 0,6·ν′·f_cd i nachylenia do wypadkowej w L/4', () => {
    const V = (GAMMA_G * q * L) / 2;
    const cot = (1000 * L) / 4 / z;

    expect(wynik('plyta-krotkiKrzyzulec', String.raw`\cot\theta`)).toBeCloseTo(cot, 2);
    expect(jeden('plyta-krotkiKrzyzulec').wartosc).toBeCloseTo((1000 * V * (1 + cot ** 2)) / (1000 * 0.6 * (1 - 30 / 250) * FCD), 1);
  });

  it('zakotwienie na podporze skrajnej, 9.7(3): pod siłą w środku kotwi się cały ściąg, a pod obciążeniem równym większa siła z krzyżulca', () => {
    const P = 60;
    const podSila = plyta({ przesla: [L], h, q: 0.001 });
    const { wynik: zSila } = policz({ ...podSila, obciazenia: [...podSila.obciazenia, { id: 'P', nazwa: 'P', dzialanie: 'G', rodzaj: 'sila', x: L / 2, P, mimosrod: 0 }] });

    expect(zSila('plyta-zakotwienieNaPodporze', 'F_{Ed}')).toBeCloseTo((1000 * GAMMA_G * P * L) / 4 / z, 0);
    expect(wynik('plyta-zakotwienieNaPodporze', 'F_{Ed}')).toBeCloseTo((GAMMA_G * q * L) / 2 / 0.9, 0);
  });

  it('rysa, 7.3.4 (7.8), z 7.3.4(1) i 7.3.4(2): z naprężenia w ściągu, a nie w płaskim przekroju', () => {
    const sigma = (1e6 * M) / GAMMA_G / (z * AS);

    expect(wynik('plyta-krotkieRysy', String.raw`\sigma_s`)).toBeCloseTo(sigma, 0);
    expect(jeden('plyta-krotkieRysy').wartosc).toBeGreaterThan(0);
  });

  it('dobór prętów bierze siłę ze ściągu', () => {
    const [przeslo] = wymiarujPlyte(w);

    expect(przeslo?.As1).toBeCloseTo((1e6 * M) / (z * FYD), 0);
    expect(przeslo?.kroki.map((k) => k.symbol)).toContain('A_{s,t}');
  });

  it('bez szerokości podpory podaje, ile ma mieć', () => {
    const s = policz(plyta({ przesla: [L], h, q, podpora: 0 })).jeden('plyta-krotkiKrzyzulec');

    expect(s.status).toBe('przekroczone');
    expect(s.opis).toContain('a podpora ma szerokość 0. Wpisz co najmniej 20 mm.');
  });
});

const uwagi = (przesla: readonly number[]): string => policz(plyta({ przesla, h: 200, q: 5 })).w.analiza.uwagi.map((u) => u.tresc).join(' ');

describe('własności płyty o dowolnie krótkich przęsłach', () => {
  const PLYT = 80;

  it('każda ma odpowiedź z liczbami, a w jednym krótkim przęśle ściąg nigdy nie jest łagodniejszy niż zwykłe zginanie', () => {
    let krotkich = 0;

    for (let ziarno = 1; ziarno <= PLYT; ziarno++) {
      const r = losowe(ziarno);
      const h = 10 * Math.round(r.miedzy(8, 30));
      const przesla = Array.from({ length: r.z([1, 2, 3]) }, (_, i) => (i === 0 ? (r.miedzy(1.2, 6) * h) / 1000 : r.miedzy(0.6, 4)));
      const wynik = analizujPlyte(plyta({ przesla, h, q: r.miedzy(2, 80), podpora: 60 }));
      assert(wynik.ok, `płyta ${ziarno}`);
      const { sprawdzenia } = wynik.analiza;
      const sciag = sprawdzenia.find((s) => s.id === 'plyta-krotkiSciag');

      for (const s of sprawdzenia) expect(s.id.startsWith('plyta-') ? Number.isFinite(s.wytezenie) : !Number.isNaN(s.wytezenie), `płyta ${ziarno}, ${s.id}`).toBe(true);

      if (!sciag || przesla.length > 1) continue;
      krotkich++;
      expect(sciag.wytezenie, `płyta ${ziarno}`).toBeGreaterThanOrEqual((sprawdzenia.find((s) => s.id === 'zginanie')?.wytezenie ?? 0) - 0.02);
    }

    expect(krotkich).toBeGreaterThan(5);
  });

  it('uwaga nazywa krótkie przęsła, a gdy są nimi wszystkie, nie wylicza ich po kolei', () => {
    expect(uwagi([0.5, 3, 3])).toMatch(/Przęsło \S+–\S+: krócej niż trzy grubości płyty/);
    expect(uwagi([0.5, 0.5, 0.5])).toContain('Wszystkie przęsła: krócej niż trzy grubości płyty');
  });

  it('podpory, które na siebie nachodzą, nie są płytą: silnik mówi, które rozsunąć', () => {
    const wynik = analizujPlyte(plyta({ przesla: [0.15, 3], h: 150, q: 5 }));

    assert(!wynik.ok);
    expect(wynik.uwagi[0]?.tresc).toContain('nachodzą na siebie. Rozsuń je albo zostaw jedną szerszą.');
  });
});
