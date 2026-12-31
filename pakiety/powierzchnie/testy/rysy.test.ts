import { analizujPlyte, nowaPlyta, type RysaPasma } from '@strzemie/silnik';
import { describe, expect, it } from 'vitest';
import { policzTex } from '../../silnik/testy/policz-tex.ts';
import { losowe } from '../../silnik/testy/pomoc.ts';
import { doborPretow, krokiRysy, policz, pretyNaMetr, rysyPlyty, zbrojeniePlyty, zPowierzchnia, type Plyta, type PodporaPlyty, type PoliczonaPlyta } from '../src/index.ts';
import { kombinacjeUzytkowe } from '../src/rysy.ts';
import { okno, plyta, prostokat } from './pomoc.ts';

const krawedz = (id: string, obrot: 'wolny' | 'zablokowany' = 'wolny'): PodporaPlyty => ({ id: `K-${id}`, rodzaj: 'krawedz', krawedz: id, ugiecie: 'zablokowany', obrot });

const PRZYPADKI: Plyta['przypadki'] = [{ id: 'P', nazwa: 'Stałe', dzialanie: 'G' }, { id: 'Q', nazwa: 'Zmienne', dzialanie: 'A' }];

function policzona(p: Plyta, gestosc = 0.5): PoliczonaPlyta {
  const w = policz(p, { gestosc });

  if (!w.ok) throw new Error(w.uwagi.map((u) => u.tresc).join(' '));

  return w;
}

interface Pasmo {
  readonly L: number;
  readonly h: number;
  readonly srednica: number;
  readonly rozstaw: number;
  readonly g: number;
  readonly q: number;
}

const OTULINA = 25;

function rysaWSilniku({ L, h, srednica, rozstaw, g, q }: Pasmo): number {
  const n = nowaPlyta();
  const [stale, zmienne] = n.obciazenia;

  if (stale?.rodzaj !== 'liniowe' || zmienne?.rodzaj !== 'liniowe') throw new Error('Wzorcowa płyta ma mieć dwa obciążenia.');

  const a = analizujPlyte({
    ...n, grubosc: h, ciezarWlasny: false, belka: { ...n.belka, dlugosc: L, podpory: n.belka.podpory.slice(0, 2).map((v, i) => ({ ...v, x: i * L, zespolona: false })) },
    zbrojenie: { ...n.zbrojenie, otulina: OTULINA, prety: [{ id: 'd', polozenie: 'dol', srednica, rozstaw, odX: 0, doX: L }] },
    obciazenia: [{ ...stale, x2: L, q1: g, q2: g }, { ...zmienne, dzialanie: 'A', x2: L, q1: q, q2: q }],
  });

  if (!a.ok) throw new Error('Pasmo się nie liczy.');

  return a.analiza.sprawdzenia.find((s) => s.id === 'sgu-rysa')?.wartosc ?? Number.NaN;
}

function rysaWPlycie({ L, h, srednica, rozstaw, g, q }: Pasmo): RysaPasma {
  const { materialy } = nowaPlyta();

  const [m] = rysyPlyty(policzona(plyta({
    obrys: prostokat(L, 3), grubosc: h, zbrojenie: { otulina: OTULINA, srednica, blizej: 'x' }, przypadki: PRZYPADKI, podpory: [krawedz('lewa'), krawedz('prawa')],
    materialy: { beton: materialy.beton, stal: materialy.stalPodluzna, ciezar: 25, poisson: 0 },
    obciazenia: [{ id: 'g', rodzaj: 'powierzchniowe', przypadek: 'P', q: g }, { id: 'q', rodzaj: 'powierzchniowe', przypadek: 'Q', q }],
  })), { dolX: { srednica, rozstaw, As: (Math.PI * srednica ** 2 * 10) / (4 * rozstaw) }, dolY: null, goraX: null, goraY: null });

  if (!m) throw new Error('Nie ma rysy dołem.');

  return m.wynik;
}

describe('szerokość rysy w płycie pracującej w jednym kierunku jest taka jak w paśmie', () => {
  it.each<Pasmo & { readonly przypadek: string }>([
    { przypadek: 'zwykły', L: 5, h: 200, srednica: 12, rozstaw: 110, g: 4, q: 5 },
    { przypadek: 'cienkie pręty', L: 4, h: 140, srednica: 8, rozstaw: 90, g: 3, q: 4 },
    { przypadek: 'gruba płyta', L: 6, h: 250, srednica: 16, rozstaw: 200, g: 5, q: 5 },
    { przypadek: 'pręty głębiej niż pas h_c,ef', L: 3.5, h: 120, srednica: 10, rozstaw: 200, g: 2, q: 6 },
    { przypadek: 'pręty rzadziej niż co 5(c + φ/2)', L: 6, h: 260, srednica: 12, rozstaw: 230, g: 6, q: 6 },
  ])('$przypadek', (p) => {
    const w = rysaWPlycie(p);

    expect(w.zarysowane).toBe(true);
    expect(w.w / rysaWSilniku(p)).toBeCloseTo(1, 2);
  });
});

it('kombinacje do rys: stałe raz, zmienne z ψ₂ albo wcale, a do pękania całe', () => {
  const { prawieStale, charakterystyczne } = kombinacjeUzytkowe(plyta({ obrys: prostokat(4, 4), podpory: [], obciazenia: [], przypadki: PRZYPADKI }));

  expect(prawieStale.map((m) => m.join()).toSorted()).toEqual(['1,0', '1,0.3']);
  expect(charakterystyczne.map((m) => m.join())).toContain('1,1');
});

const slup = (id: string, x: number, y: number): PodporaPlyty => ({ id, rodzaj: 'slup', x, y, a: 300, b: 300, ugiecie: 'zablokowany' });

function losowaPlyta(r: ReturnType<typeof losowe>): Plyta {
  return plyta({
    obrys: prostokat(8, 6), grubosc: Math.round(r.miedzy(110, 350)), otwory: r.z([[], [okno(3, 2.5, 0.8, 0.6)]]), zbrojenie: { otulina: r.z([20, 35]), srednica: r.z([8, 12, 20]) },
    materialy: { beton: r.z(['C20/25', 'C30/37', 'C50/60'] as const), stal: 'B500SP', ciezar: 25 }, przypadki: [{ id: 'P', nazwa: 'Stałe', dzialanie: 'G', ciezarWlasny: true }, { id: 'Q', nazwa: 'Zmienne', dzialanie: r.z(['A', 'E', 'snieg'] as const) }],
    podpory: r.z([[krawedz('dol'), krawedz('gora', 'zablokowany')], [krawedz('dol'), krawedz('prawa'), krawedz('gora'), krawedz('lewa')], [slup('A', 0.3, 0.3), slup('B', 7.7, 0.3), slup('C', 7.7, 5.7), slup('D', 0.3, 5.7), slup('E', 5, 3)]]),
    obciazenia: [{ id: 'q', rodzaj: 'powierzchniowe', przypadek: 'Q', q: r.miedzy(0.5, 15) }], ...(r.los() < 0.5 && { srodowisko: { ekspozycja: r.z(['XC3', 'XD1'] as const), wilgotnosc: r.miedzy(40, 80), wiekObciazenia: 28 } }),
  });
}

describe('rysy losowych płyt', () => {
  const plyty = Array.from({ length: 30 }, (_, i) => {
    const p = losowaPlyta(losowe(1200 + i));

    expect(zPowierzchnia.safeParse(p).success).toBe(true);

    const w = policzona(p, 0.3);
    const prety = doborPretow(zbrojeniePlyty(w), p.zbrojenie.srednica);

    return { p, w, prety, lista: rysyPlyty(w, prety) };
  });

  it('każda warstwa prętów ma policzoną rysę', () => {
    for (const { p, lista } of plyty) {
      expect(lista.length, JSON.stringify(p)).toBeGreaterThan(0);

      for (const m of lista) expect(Number.isFinite(m.wykorzystanie) && m.wykorzystanie >= 0, `${m.warstwa} w ${JSON.stringify(p)}`).toBe(true);
    }

    const wszystkie = plyty.flatMap(({ lista }) => lista);

    expect(wszystkie.some((m) => !m.wynik.zarysowane)).toBe(true);
    expect(wszystkie.some((m) => m.wynik.zarysowane && m.wykorzystanie <= 1)).toBe(true);
    expect(wszystkie.some((m) => m.wystarczyRozstaw !== null)).toBe(true);
  });

  it('podany rozstaw naprawdę wystarcza, a o 10 mm większy nie', () => {
    let sprawdzone = 0;

    for (const { p, w, prety, lista } of plyty) for (const m of lista) {
      if (m.wystarczyRozstaw === null) continue;
      const przy = (rozstaw: number): number => rysyPlyty(w, { ...prety, [m.warstwa]: pretyNaMetr(0, p.zbrojenie.srednica, rozstaw) }).find((q) => q.warstwa === m.warstwa)?.wykorzystanie ?? Number.NaN;

      expect(przy(m.wystarczyRozstaw)).toBeLessThanOrEqual(1);
      expect(przy(m.wystarczyRozstaw + 10)).toBeGreaterThan(1);
      sprawdzone++;
    }

    expect(sprawdzone).toBeGreaterThan(0);
  });

  it('każdy krok liczy się z tego, co pokazuje, i ma punkt normy: 7.1(2), 7.3.1(5), 7.3.2(3), 7.3.4(1), 7.3.4(2), 7.3.4(3), 7.4.3(5), 3.2.7(4), tabl. 7.1N', () => {
    for (const { p, lista } of plyty) for (const m of lista) for (const k of krokiRysy(p, m)) {
      expect(k.norma, k.symbol).toBe('EC2-1-1:2008');
      expect(Math.abs(policzTex(k.podstawienie) - k.wynik), `${m.warstwa}: ${k.symbol} = ${k.podstawienie}, a wynik to ${k.wynik}`).toBeLessThanOrEqual(0.03 * Math.abs(k.wynik) + (k.jednostka === '%' ? 0.6 : 0.012));
    }
  });
});
