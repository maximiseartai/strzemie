import { describe, expect, it } from 'vitest';
import { policzTex } from '../../silnik/testy/policz-tex.ts';
import { losowe } from '../../silnik/testy/pomoc.ts';
import { doborPretow, krokiPrzebicia, policz, przebiciePlyty, wysokosciUzyteczne, wytrzymalosci, zbrojeniePlyty, zPowierzchnia, type Plyta, type PodporaPlyty, type PretyWarstw, type Przebicie, type PrzebicieWMiejscu } from '../src/index.ts';
import { okno, plyta, prostokat } from './pomoc.ts';

const slup = (id: string, x: number, y: number, a = 300, b = a): PodporaPlyty => ({ id, rodzaj: 'slup', x, y, a, b, ugiecie: 'zablokowany' });

const WARSTWA = { srednica: 12, rozstaw: 100, As: 11.31 } as const;

const PRETY: PretyWarstw = { dolX: WARSTWA, dolY: WARSTWA, goraX: WARSTWA, goraY: WARSTWA };

function sprawdz(p: Plyta, prety: PretyWarstw | 'dobrane' = PRETY, gestosc = 0.4): PrzebicieWMiejscu[] {
  const w = policz(p, { gestosc });

  if (!w.ok) throw new Error(w.uwagi.map((u) => u.tresc).join(' '));

  return przebiciePlyty(w, prety === 'dobrane' ? doborPretow(zbrojeniePlyty(w), p.zbrojenie.srednica) : prety);
}

const idMiejsca = ({ co }: PrzebicieWMiejscu): string => (co.rodzaj === 'slup' ? co.podpora.id : co.obciazenie.id);

const jestPrzebiciem = (m: PrzebicieWMiejscu): m is Przebicie => m.rodzaj === 'przebicie';

function miejsce(lista: readonly PrzebicieWMiejscu[], id: string): Przebicie {
  const m = lista.filter(jestPrzebiciem).find((q) => idMiejsca(q) === id);

  if (!m) throw new Error(`Nie ma miejsca ${id}.`);

  return m;
}

const NAROZA = [slup('A', 0.15, 0.15), slup('B', 5.85, 0.15), slup('C', 5.85, 3.85), slup('D', 0.15, 3.85)];

const naCzterech = (v: Partial<Plyta> = {}): Plyta => plyta({ obrys: prostokat(6, 4), podpory: NAROZA, obciazenia: [{ id: 'q', rodzaj: 'powierzchniowe', przypadek: 'P', q: 10 }], ...v });

const Z_SILA = { id: 'P', rodzaj: 'sila', przypadek: 'P', x: 3, y: 2, P: 300 } as const;

const GAMMA = 1.35;

describe('przebicie płyty liczone ręcznie', () => {
  const { d, vRdMax, vRdc } = (() => {
    const [p, wys] = [naCzterech(), wysokosciUzyteczne(naCzterech())];
    const srednia = (wys.x + wys.y) / 2;
    const { beton: { fck }, fcd } = wytrzymalosci(p);
    const ro = Math.sqrt((1131 / (1000 * wys.x)) * (1131 / (1000 * wys.y)));

    return { d: srednia, vRdMax: 0.24 * (1 - fck / 250) * fcd, vRdc: (0.18 / p.parametry.gammaC) * 2 * Math.cbrt(100 * ro * fck) };
  })();

  it('słup w narożu bierze ćwierć obciążenia, a obwód to dwa pół boki i ćwiartka koła: 6.4.2(1), 6.4.3(1), 6.4.3(6)', () => {
    const m = miejsce(sprawdz(naCzterech()), 'A').wynik;
    const V = (GAMMA * 10 * 6 * 4) / 4;
    const u = 2 * 0.3 + (Math.PI * 2 * d) / 2e3;

    expect(m.dane.sila.VEd).toBeCloseTo(V, 1);
    expect(m.obwod.u).toBeCloseTo(u, 6);
    expect(m.naObwodzie).toBeCloseTo((1.5 * V) / (u * d) / vRdc, 3);
    expect(m.przyLicu).toBeCloseTo((1.5 * V) / (Math.min(3 * d / 1e3, 0.6) * d) / vRdMax, 3);
  });

  it('siła na polu 200 × 200 nie przekazuje momentu, więc β = 1: 6.4.3(3), 6.4.4(1) i 6.4.5(3)', () => {
    const m = miejsce(sprawdz(naCzterech({ obciazenia: [{ ...Z_SILA, slad: { a: 200, b: 200 } }] })), 'P').wynik;
    const u = 0.8 + (4 * Math.PI * d) / 1e3;

    expect(m.moment.beta).toBeCloseTo(1, 9);
    expect(m.obwod.u).toBeCloseTo(u, 6);
    expect(m.naObwodzie).toBeCloseTo((GAMMA * 300) / (u * d) / vRdc, 3);
    expect(m.przyLicu).toBeCloseTo((GAMMA * 300) / (0.8 * d) / vRdMax, 3);
  });

  it('siła w punkcie dostaje najmniejsze pole, na którym beton przy licu wytrzyma: 6.4.5(3)', () => {
    const m = miejsce(sprawdz(naCzterech({ obciazenia: [Z_SILA] })), 'P');

    expect(m.dobranySladMm).toBe(10 * Math.ceil((GAMMA * 300 * 1e3) / (4 * d * vRdMax) / 10));
    expect(m.wynik.przyLicu).toBeLessThanOrEqual(1);
  });

  it('siła wprost nad słupem idzie w słup: nie powiększa jego przebicia, a zostaje docisk, 6.7(2)', () => {
    const bez = miejsce(sprawdz(naCzterech()), 'A').wynik.dane.sila.VEd;
    const zSila = sprawdz(naCzterech({ obciazenia: [...naCzterech().obciazenia, { ...Z_SILA, x: 0.15, y: 0.15, slad: { a: 200, b: 200 } }] }));

    expect(miejsce(zSila, 'A').wynik.dane.sila.VEd).toBeCloseTo(bez, 1);
    const nad = zSila.find((m) => idMiejsca(m) === 'P');

    expect(nad?.rodzaj).toBe('docisk');
    expect(nad?.wykorzystanie).toBeCloseTo((GAMMA * 300 * 1e3) / (200 * 200 * wytrzymalosci(naCzterech()).fcd), 9);
  });

  it('słup, który ciągnie płytę w dół, rozciąga pręty dolne, a nie górne', () => {
    const p = naCzterech({ obciazenia: [{ id: 'q', rodzaj: 'powierzchniowe', przypadek: 'P', q: -10 }] });
    const lista = sprawdz(p, { ...PRETY, goraX: null, goraY: null });

    expect(miejsce(lista, 'A').rozciagane).toBe('dol');
    expect(miejsce(lista, 'A').wynik.dane.ro).toBeGreaterThan(0);
  });
});

const LUK_L = [{ id: 'a', x: 0, y: 0 }, { id: 'b', x: 9, y: 0 }, { id: 'c', x: 9, y: 4 }, { id: 'd', x: 5, y: 4 }, { id: 'e', x: 5, y: 8 }, { id: 'f', x: 0, y: 8 }];

const UKOSNA = [{ id: 'a', x: 0, y: 0 }, { id: 'b', x: 9, y: 1 }, { id: 'c', x: 7.5, y: 7 }, { id: 'd', x: 1, y: 6 }];

const OSTRA = [{ id: 'a', x: 0, y: 0 }, { id: 'b', x: 9, y: 1.5 }, { id: 'c', x: 3, y: 7 }];

function losowaPlyta(r: ReturnType<typeof losowe>): Plyta {
  const obrys = r.z([prostokat(9, 8), LUK_L, UKOSNA, OSTRA]);
  const wezly = obrys.map(({ x, y }, i) => slup(`S${i}`, x + r.miedzy(-0.1, 0.1), y + r.miedzy(-0.1, 0.1), r.miedzy(200, 700), r.miedzy(200, 700)));

  return plyta({
    obrys, grubosc: Math.round(r.z([r.miedzy(100, 400), r.miedzy(100, 400), r.miedzy(100, 400), 2800])), otwory: r.z([[], [okno(2.6, 3, r.miedzy(0.1, 1), r.miedzy(0.1, 0.6))], [{ id: 'O', ksztalt: 'kolo', x: 3, y: 3.2, r: r.miedzy(0.05, 0.4) }], [okno(2.7, 2.7, 0.3, 1), okno(3.3, 2.7, 0.3, 1), okno(3.05, 3.1, 0.2, 0.4)]]),
    materialy: { beton: r.z(['C20/25', 'C30/37', 'C50/60'] as const), stal: 'B500SP', ciezar: 25 }, zbrojenie: { otulina: r.z([20, 30]), srednica: r.z([8, 12, 16]) },
    przypadki: [{ id: 'P', nazwa: 'Stałe', dzialanie: 'G', ciezarWlasny: true }, { id: 'Q', nazwa: 'Zmienne', dzialanie: 'A' }],
    podpory: r.z([(v: PodporaPlyty): PodporaPlyty => v, (v: PodporaPlyty): PodporaPlyty => ({ ...v, ugiecie: { sztywnosc: r.miedzy(2e4, 4e5) } })].map((zmien) => [...wezly, slup('W', r.miedzy(2, 4), r.miedzy(2, 4), r.miedzy(150, 800), r.miedzy(150, 800))].map((v, i) => (i % 2 === 0 ? zmien(v) : v)))),
    obciazenia: [
      { id: 'q', rodzaj: 'powierzchniowe', przypadek: 'Q', q: r.miedzy(0, 20) }, { id: 'F', rodzaj: 'sila', przypadek: 'Q', x: r.miedzy(1, 4), y: r.miedzy(0.95, 3), P: r.miedzy(-200, 900) },
      { id: 'E', rodzaj: 'sila', przypadek: 'P', x: 1.2, y: 0.2, P: r.miedzy(40, 200), slad: { a: r.miedzy(50, 900), b: r.miedzy(50, 900) } },
    ],
  });
}

interface Policzona {
  readonly p: Plyta;
  readonly lista: readonly PrzebicieWMiejscu[];
}

const dowolna = (ziarno: number): Policzona => {
  const p = losowaPlyta(losowe(ziarno));

  expect(zPowierzchnia.safeParse(p).success, `płyta ${ziarno}`).toBe(true);

  return { p, lista: sprawdz(p, 'dobrane', 0.25) };
};

const ZIARNA = Array.from({ length: 40 }, (_, i) => 700 + i);

describe('miejsca, w których zwykły obwód się nie mieści', () => {
  it('w bloku 2 × 2 m o grubości 1 m obwód 2d wychodzi z płyty, więc decyduje bliższy: 6.4.4(2)', () => {
    const p = plyta({ obrys: prostokat(2, 2), grubosc: 1000, podpory: [slup('S', 1, 1, 400), slup('T', 0.1, 0.1, 200), slup('U', 1.9, 0.1, 200), slup('W', 0.1, 1.9, 200)], obciazenia: [{ id: 'q', rodzaj: 'powierzchniowe', przypadek: 'P', q: 2000 }] });
    const m = miejsce(sprawdz(p), 'S').wynik;
    const { a, u } = m.obwod;

    expect(a).toBeLessThan((2 * m.dane.d) / 1e3);
    expect(m.vRd).toBeCloseTo((m.nosnosc.vRdc * 2 * m.dane.d) / (1e3 * a), 9);
    expect(m.naObwodzie).toBeCloseTo((m.moment.beta * m.czescSily * m.dane.sila.VEd) / (u * m.dane.d) / m.vRd, 9);
    expect(m.naObwodzie).toBeGreaterThanOrEqual((1.15 * m.dane.sila.VEd * 0.75) / ((1.6 + 2 * Math.PI * 0.75) * m.dane.d) / ((m.nosnosc.vRdc * 2 * m.dane.d) / 750) - 0.02);
  });

  it('słup, którego środek leży za krawędzią, podpiera płytę częścią, która jest pod nią', () => {
    const podpory = [slup('A', -0.05, 2, 300), ...NAROZA.slice(1, 3)];
    const m = miejsce(sprawdz(naCzterech({ podpory })), 'A').wynik;

    expect(m.dane.pole.bok.L).toBeCloseTo(0.1, 9);
    expect(m.dane.pole.bok.B).toBeCloseTo(0.3, 9);
    expect(m.obwod.polozenie).toBe('krawedz');
  });

  it('otwór, który zabiera pół słupa, zostawia mu drugie pół', () => {
    const m = miejsce(sprawdz(naCzterech({ podpory: [...NAROZA, slup('W', 3, 2, 400)], otwory: [okno(3, 1.5, 1, 1)] })), 'W').wynik;

    const { srodek, bok } = m.dane.pole;

    expect([srodek.L, srodek.B, bok.L, bok.B].map((v) => Math.round(1e6 * v))).toEqual([2_900_000, 2_000_000, 200_000, 400_000]);
    expect(m.obwod.u).toBeGreaterThan(0.4);
  });
});

describe('przebicie losowych płyt, 6.4', () => {
  const plyty = ZIARNA.map(dowolna);

  it('każdy słup i każda siła mają policzone wykorzystanie', () => {
    for (const { p, lista } of plyty) {
      expect(lista.map(idMiejsca)).toEqual([...p.podpory.filter((v) => v.rodzaj === 'slup'), ...p.obciazenia.filter((o) => o.rodzaj === 'sila')].map((v) => v.id));

      for (const m of lista) {
        expect(m.wykorzystanie, `${idMiejsca(m)} w płycie ${JSON.stringify(p)}`).toBeGreaterThanOrEqual(0);
        expect(Number.isFinite(m.wykorzystanie), `${idMiejsca(m)} w płycie ${JSON.stringify(p)}`).toBe(true);

        if (m.rodzaj === 'przebicie') expect(m.wykorzystanie > 1, idMiejsca(m)).toBe(m.wynik.zbrojenie.rodzaj === 'niewystarczy');
      }
    }
  });

  it('losowanie trafia w każdą odpowiedź: bez prętów, z prętami i w każdy powód, dla którego pręty nie wystarczą', () => {
    const odpowiedzi = plyty.flatMap(({ lista }) => lista.filter(jestPrzebiciem).map(({ wynik: { zbrojenie } }) => (zbrojenie.rodzaj === 'niewystarczy' ? zbrojenie.powod : zbrojenie.rodzaj)));

    expect(new Set(odpowiedzi)).toEqual(new Set(['niepotrzebne', 'dobrane', 'beton przy licu', 'granica normy', 'cienka plyta', 'mala plyta']));
  });

  it('na podanej grubości przebicie wytrzyma sam beton, a na mniejszej o 10 mm nie: 6.4.3(2)', () => {
    let sprawdzone = 0;

    for (const { p, lista } of plyty.slice(0, 24)) {
      const m = lista.filter(jestPrzebiciem).find((q) => q.gruboscBezPretowMm !== null && q.co.rodzaj === 'slup' && q.gruboscBezPretowMm > p.grubosc + 10);

      if (!m || m.gruboscBezPretowMm === null) continue;
      const prety = (['x', 'y'] as const).map((os) => ({ srednica: 1, rozstaw: 1, As: m.As[os] }));
      const [x = null, y = null] = prety;
      const przy = (grubosc: number): Przebicie['wynik'] => miejsce(sprawdz({ ...p, grubosc }, { dolX: x, goraX: x, dolY: y, goraY: y }, 0.25), idMiejsca(m)).wynik;
      const [starczy, zaMalo] = [przy(m.gruboscBezPretowMm), przy(m.gruboscBezPretowMm - 10)];

      expect(Math.max(starczy.naObwodzie, starczy.przyLicu)).toBeLessThanOrEqual(1.001);
      expect(Math.max(zaMalo.naObwodzie, zaMalo.przyLicu)).toBeGreaterThan(p.podpory.every((v) => v.ugiecie === 'zablokowany') ? 0.999 : 0.9);
      sprawdzone++;
    }

    expect(sprawdzone).toBeGreaterThan(5);
  });

  it('każdy krok liczy się z tego, co pokazuje, i ma punkt normy: 6.4.2, rys. 6.13, 6.4.3(2), 6.4.5(1), 6.4.5(4), 9.4.3(1), 9.4.3(2)', () => {
    for (const { p, lista } of plyty) for (const m of lista) {
      const kroki = krokiPrzebicia(p, m);

      for (const k of kroki) {
        const [wartosc, zaokraglenie] = [policzTex(k.podstawienie), 0.02 * Math.abs(k.wynik) + (k.jednostka === '%' ? 0.6 : k.jednostka === 'kN' ? 0.08 : 0.006)];

        expect(k.norma, k.symbol).toBe('EC2-1-1:2008');

        if (k.symbol === 's_r') expect(Math.floor(wartosc / 5) * 5).toBe(k.wynik);
        else expect(Math.abs(wartosc - k.wynik), `${idMiejsca(m)}: ${k.symbol} = ${k.podstawienie}, a wynik to ${k.wynik}`).toBeLessThanOrEqual(zaokraglenie);
      }
    }
  });
});
