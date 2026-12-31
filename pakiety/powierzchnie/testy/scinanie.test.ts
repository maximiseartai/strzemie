import { describe, expect, it } from 'vitest';
import { policzTex } from '../../silnik/testy/policz-tex.ts';
import { losowe } from '../../silnik/testy/pomoc.ts';
import { doborPretow, krokiScinania, policz, scinaniePlyty, wytrzymalosci, zbrojeniePlyty, zPowierzchnia, type Plyta, type PodporaPlyty, type PretyWarstw, type ScinaniePrzyPodporze } from '../src/index.ts';
import { najwiekszaSrednia } from '../src/scinanie.ts';
import { okno, plyta, prostokat } from './pomoc.ts';

const Q = 10;

const GAMMA = 1.35;

const WARSTWA = { srednica: 12, rozstaw: 100, As: 11.31 } as const;

const PRETY: PretyWarstw = { dolX: WARSTWA, dolY: WARSTWA, goraX: WARSTWA, goraY: WARSTWA };

const krawedz = (id: string, obrot: 'wolny' | 'zablokowany' = 'wolny'): PodporaPlyty => ({ id, rodzaj: 'krawedz', krawedz: id, ugiecie: 'zablokowany', obrot });

const sciana = (x: number, B: number): PodporaPlyty => ({ id: 'S', rodzaj: 'linia', a: { x, y: 0 }, b: { x, y: B }, ugiecie: 'zablokowany' });

function sprawdz(p: Plyta, prety: PretyWarstw | 'dobrane' = PRETY, gestosc = 1): ScinaniePrzyPodporze[] {
  const w = policz(p, { gestosc });

  if (!w.ok) throw new Error(w.uwagi.map((u) => u.tresc).join(' '));

  return scinaniePlyty(w, prety === 'dobrane' ? doborPretow(zbrojeniePlyty(w), p.zbrojenie.srednica) : prety);
}

function przy(lista: readonly ScinaniePrzyPodporze[], id: string): ScinaniePrzyPodporze {
  const m = lista.find((q) => q.podpora.id === id);

  if (!m) throw new Error(`Nie ma podpory ${id}.`);

  return m;
}

interface Pasmo {
  readonly dlugosc: number;
  readonly podpory: readonly PodporaPlyty[];
  readonly q?: number;
  readonly grubosc?: number;
}

const pasmo = ({ dlugosc, podpory, q = Q, grubosc = 200 }: Pasmo): Plyta => plyta({
  obrys: prostokat(dlugosc, 3), podpory: [...podpory], grubosc, obciazenia: [{ id: 'q', rodzaj: 'powierzchniowe', przypadek: 'P', q }], materialy: { beton: 'C30/37', stal: 'B500SP', ciezar: 25, poisson: 0 },
});

const sila = (m: ScinaniePrzyPodporze): number => Math.abs(m.wynik.dane.v);

const ZAPAS_NA_SZCZYT = 1.1;

function zeWzoru(m: ScinaniePrzyPodporze, wzor: number): void {
  expect(sila(m), m.podpora.id).toBeGreaterThan(0.99 * wzor);
  expect(sila(m), m.podpora.id).toBeLessThan(ZAPAS_NA_SZCZYT * wzor);
}

describe('siła poprzeczna przy podporze jak w belce i w tablicach', () => {
  const q = GAMMA * Q;

  it('pasmo swobodne: q·l/2', () => {
    const lista = sprawdz(pasmo({ dlugosc: 5, podpory: [krawedz('lewa'), krawedz('prawa')] }));

    for (const id of ['lewa', 'prawa']) zeWzoru(przy(lista, id), (q * 5) / 2);
  });

  it('pasmo utwierdzone z jednej strony: 5/8 i 3/8 q·l', () => {
    const lista = sprawdz(pasmo({ dlugosc: 5, podpory: [krawedz('lewa', 'zablokowany'), krawedz('prawa')] }));

    zeWzoru(przy(lista, 'lewa'), (5 / 8) * q * 5);
    zeWzoru(przy(lista, 'prawa'), (3 / 8) * q * 5);
    expect(przy(lista, 'lewa').rozciagane).toBe('gora');
    expect(przy(lista, 'prawa').rozciagane).toBe('dol');
  });

  it('ściana pod przęsłami 6 i 3 m: liczy się siła z gorszej strony, a nie cała reakcja', () => {
    const M = (q * (6 ** 3 + 3 ** 3)) / (8 * 9);
    const m = przy(sprawdz(pasmo({ dlugosc: 9, podpory: [krawedz('lewa'), krawedz('prawa'), sciana(6, 3)] })), 'S');

    zeWzoru(m, (q * 6) / 2 + M / 6);
    expect(m.strona).toBe('lewa');
  });

  it('kwadrat swobodny, ν = 0,3: największa reakcja 0,420·q·a w środku boku, Timoshenko, tabl. 8', () => {
    const p = plyta({ obrys: prostokat(4, 4), podpory: ['dol', 'prawa', 'gora', 'lewa'].map((id) => krawedz(id)), obciazenia: [{ id: 'q', rodzaj: 'powierzchniowe', przypadek: 'P', q: Q }], materialy: { beton: 'C30/37', stal: 'B500SP', ciezar: 25, poisson: 0.3 } });

    for (const m of sprawdz(p)) expect(sila(m) / (0.42 * q * 4), m.podpora.id).toBeCloseTo(1, 1);
  });

  it('średnia na szerokości 2d ścina szczyt trójkątny do trzech czwartych', () => {
    const szczyt = najwiekszaSrednia(Float64Array.of(0, 1, 2), Float64Array.of(0, 8, 0), 1);

    expect(szczyt.v).toBeCloseTo(6, 9);
    expect(szczyt.s).toBeCloseTo(1, 9);
  });
});

describe('nośność', () => {
  it('sam beton: 6.2.2(1), wzór (6.2.a) dla d = 164 mm i 1131 mm²/m', () => {
    const { wynik } = przy(sprawdz(pasmo({ dlugosc: 5, podpory: [krawedz('lewa'), krawedz('prawa')] })), 'lewa');
    const reczna = (0.18 / 1.4) * 2 * Math.cbrt((100 * 1131 * 30) / (1000 * 164)) * 164;

    expect(wynik.dane.d).toBe(164);
    expect(wynik.nosnoscBetonu).toBeCloseTo(reczna, 1);
  });

  it('pręty na ścinanie przenoszą całą siłę, a cot θ nie przekracza 2: 6.2.3(2), 6.2.3(3), 9.2.2(5)', () => {
    const m = przy(sprawdz(pasmo({ dlugosc: 5, grubosc: 240, q: 60, podpory: [krawedz('lewa'), krawedz('prawa')] })), 'lewa');
    const { zbrojenie, dane: { d, fywd } } = m.wynik;

    if (zbrojenie.rodzaj !== 'dobrane') throw new Error(`Miały być pręty, a jest: ${zbrojenie.rodzaj}.`);
    const { cotTheta, aswCm2NaM2, najmniej } = zbrojenie.prety;

    expect(cotTheta).toBe(2);
    expect((aswCm2NaM2 / 1e4) * 0.9 * d * fywd * cotTheta).toBeGreaterThanOrEqual(sila(m) - 1e-6);
    expect(najmniej).toBeCloseTo((1e4 * 0.08 * Math.sqrt(30)) / wytrzymalosci(pasmo({ dlugosc: 5, podpory: [] })).fyk, 6);
  });
});

const UKOSNA = [{ id: 'dol', x: 0, y: 0 }, { id: 'prawa', x: 8, y: 1.5 }, { id: 'gora', x: 7, y: 6 }, { id: 'lewa', x: 0.5, y: 5 }];

function losowaPlyta(r: ReturnType<typeof losowe>): Plyta {
  const krawedzie = r.z([['dol', 'gora'], ['lewa', 'prawa'], ['dol', 'prawa', 'gora', 'lewa'], ['dol', 'lewa', 'gora']]);

  const wSrodku: PodporaPlyty = { id: 'S', rodzaj: 'linia', a: { x: r.miedzy(1, 7), y: 1.6 }, b: { x: r.miedzy(1, 7), y: 4.8 }, ugiecie: r.z<PodporaPlyty['ugiecie']>(['zablokowany', { sztywnosc: 1e5 }]) };

  return plyta({
    obrys: r.z([prostokat(8, 6), UKOSNA]), grubosc: Math.round(r.miedzy(90, 350)), otwory: r.z([[], [okno(3, 2.5, r.miedzy(0.2, 1), r.miedzy(0.2, 1))]]),
    materialy: { beton: r.z(['C16/20', 'C30/37', 'C50/60'] as const), stal: 'B500SP', ciezar: 25 }, zbrojenie: { otulina: r.z([20, 30]), srednica: r.z([8, 12, 16]) },
    przypadki: [{ id: 'P', nazwa: 'Stałe', dzialanie: 'G', ciezarWlasny: true }, { id: 'Q', nazwa: 'Zmienne', dzialanie: 'A' }],
    podpory: [
      ...krawedzie.map((id): PodporaPlyty => ({ id: `K-${id}`, rodzaj: 'krawedz', krawedz: id, ugiecie: 'zablokowany', obrot: r.z(['wolny', 'zablokowany', { sztywnosc: 5000 }]), ...(r.los() < 0.15 && { tylkoDociska: true }) })),
      ...(r.los() < 0.6 ? [wSrodku] : []),
    ],
    obciazenia: [{ id: 'q', rodzaj: 'powierzchniowe', przypadek: 'Q', q: r.miedzy(1, 5) * r.z([1, 1, 10, 60]) }, { id: 'F', rodzaj: 'sila', przypadek: 'Q', x: r.miedzy(1, 6.5), y: r.miedzy(1.6, 4.8), P: r.miedzy(0, 200), slad: { a: 200, b: 200 } }],
  });
}

describe('ścinanie losowych płyt', () => {
  const plyty = Array.from({ length: 40 }, (_, i) => {
    const p = losowaPlyta(losowe(900 + i));

    expect(zPowierzchnia.safeParse(p).success, `płyta ${i}`).toBe(true);

    return { p, lista: sprawdz(p, 'dobrane', 0.3) };
  });

  it('każda podparta krawędź i ściana ma policzone wykorzystanie', () => {
    for (const { p, lista } of plyty) {
      expect(lista.map((m) => m.podpora.id)).toEqual(p.podpory.map((v) => v.id));

      for (const m of lista) {
        expect(Number.isFinite(m.wykorzystanie), `${m.podpora.id} w ${JSON.stringify(p)}`).toBe(true);
        expect(m.wykorzystanie > 1, m.podpora.id).toBe(m.wynik.zbrojenie.rodzaj === 'niewystarczy');
      }
    }
  });

  it('losowanie trafia w każdą odpowiedź', () => {
    const odpowiedzi = plyty.flatMap(({ lista }) => lista.map(({ wynik: { zbrojenie } }) => (zbrojenie.rodzaj === 'niewystarczy' ? zbrojenie.powod : zbrojenie.rodzaj)));

    expect(new Set(odpowiedzi)).toEqual(new Set(['niepotrzebne', 'dobrane', 'beton krzyzulcow', 'cienka plyta']));
  });

  it('na podanej grubości wystarcza sam beton, a na mniejszej o 10 mm nie', () => {
    let sprawdzone = 0;

    for (const { p, lista } of plyty) {
      const m = lista.find((q) => q.gruboscBezPretowMm !== null && q.gruboscBezPretowMm > p.grubosc + 10);

      if (!m || m.gruboscBezPretowMm === null || sprawdzone > 9) continue;
      const warstwa = (os: 'x' | 'y') => ({ srednica: 1, rozstaw: 1, As: m.As[os] });
      const samBeton = (grubosc: number): number => przy(sprawdz({ ...p, grubosc }, { dolX: warstwa('x'), goraX: warstwa('x'), dolY: warstwa('y'), goraY: warstwa('y') }, 0.3), m.podpora.id).wynik.samBeton;

      expect(samBeton(m.gruboscBezPretowMm), `${m.podpora.id} w ${JSON.stringify(p)}`).toBeLessThanOrEqual(1.005);
      expect(samBeton(m.gruboscBezPretowMm - 10)).toBeGreaterThan(p.podpory.every((v) => v.ugiecie === 'zablokowany') ? 0.955 : 0.9);
      sprawdzone++;
    }

    expect(sprawdzone).toBeGreaterThan(7);
  });

  it('każdy krok liczy się z tego, co pokazuje, i ma punkt normy: 6.2.1(3), 6.2.1(8), 6.2.3(1), 9.3.2(2), rys. 5.3', () => {
    for (const { p, lista } of plyty) for (const m of lista) for (const k of krokiScinania(p, m)) {
      expect(k.norma, k.symbol).toBe('EC2-1-1:2008');
      expect(Math.abs(policzTex(k.podstawienie) - k.wynik), `${m.podpora.id}: ${k.symbol} = ${k.podstawienie}, a wynik to ${k.wynik}`).toBeLessThanOrEqual(0.02 * Math.abs(k.wynik) + (k.jednostka === '%' ? 0.6 : 0.06));
    }
  });
});
