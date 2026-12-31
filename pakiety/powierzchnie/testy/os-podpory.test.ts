import { describe, expect, it } from 'vitest';
import { losowe } from '../../silnik/testy/pomoc.ts';
import { policz, stanPlyty, type Plyta, type PodporaPlyty, type Punkt } from '../src/index.ts';
import { plyta } from './pomoc.ts';

const Q = 10;

const SZEROKOSC = 3;

interface Przesla {
  readonly lewe: number;
  readonly prawe: number;
  readonly kat: number;
}

const obroc = (kat: number) => ({ x, y }: Punkt): Punkt => ({ x: x * Math.cos(kat) - y * Math.sin(kat), y: x * Math.sin(kat) + y * Math.cos(kat) });

const krawedz = (id: string): PodporaPlyty => ({ id, rodzaj: 'krawedz', krawedz: id, ugiecie: 'zablokowany', obrot: 'wolny' });

function dwuprzeslowa({ lewe, prawe, kat }: Przesla): Plyta {
  const [L, o] = [lewe + prawe, obroc(kat)];

  return plyta({
    obrys: [{ id: 'dol', x: 0, y: 0 }, { id: 'prawa', x: L, y: 0 }, { id: 'gora', x: L, y: SZEROKOSC }, { id: 'lewa', x: 0, y: SZEROKOSC }].map(({ id, ...p }) => ({ id, ...o(p) })),
    podpory: [krawedz('lewa'), krawedz('prawa'), { id: 'S', rodzaj: 'linia', a: o({ x: lewe, y: 0 }), b: o({ x: lewe, y: SZEROKOSC }), ugiecie: 'zablokowany' }],
    obciazenia: [{ id: 'q', rodzaj: 'powierzchniowe', przypadek: 'P', q: Q }], materialy: { beton: 'C30/37', stal: 'B500SP', ciezar: 25, poisson: 0 },
  });
}

interface Wynik {
  readonly ugiecie: number;
  readonly naMetr: (id: string) => number;
}

function wynik(p: Przesla): Wynik {
  const w = policz(dwuprzeslowa(p), { gestosc: 0.6 });

  if (!w.ok) throw new Error(w.uwagi.map((u) => u.tresc).join(' '));
  const s = stanPlyty(w, [1]);

  return {
    ugiecie: s.ruch.reduce((naj, v, i) => (i % 3 === 0 ? Math.max(naj, v) : naj), 0),
    naMetr: (id) => ([...s.reakcje.filter((r) => r.idPodpory === id), ...s.naroza.filter((n) => n.podpory.includes(id))].reduce((suma, r) => suma + r.R, 0)) / SZEROKOSC,
  };
}

const zBelki = ({ lewe, prawe }: Przesla): Readonly<Record<'lewa' | 'S' | 'prawa', number>> => {
  const M = (Q * (lewe ** 3 + prawe ** 3)) / (8 * (lewe + prawe));
  const [lewa, prawa] = [(Q * lewe) / 2 - M / lewe, (Q * prawe) / 2 - M / prawe];

  return { lewa, prawa, S: Q * (lewe + prawe) - lewa - prawa };
};

describe('ściana pod płytą podpiera ją, ale nie trzyma na obrót', () => {
  const r = losowe(88);
  const przypadki: Przesla[] = [{ lewe: 6, prawe: 3, kat: 0 }, ...Array.from({ length: 12 }, () => ({ lewe: r.miedzy(3, 7), prawe: r.miedzy(3, 7), kat: r.miedzy(0, Math.PI) }))];

  it.each(przypadki)('przęsła $lewe i $prawe m obrócone o $kat: reakcje jak z równania trzech momentów', (p) => {
    const [w, belka] = [wynik(p), zBelki(p)];

    for (const id of ['lewa', 'S', 'prawa'] as const) expect(Math.abs(w.naMetr(id) - belka[id]) / (Q * p.lewe), `${id}: ${w.naMetr(id)}, a w belce ${belka[id]}`).toBeLessThan(0.02);
  });

  it('obrót całej płyty nie zmienia ugięcia', () => {
    const prosto = wynik({ lewe: 6, prawe: 3, kat: 0 }).ugiecie;

    for (const kat of [0.3, 0.52, 0.785, 1.1, 2.4]) expect(wynik({ lewe: 6, prawe: 3, kat }).ugiecie / prosto, `obrót ${kat}`).toBeCloseTo(1, 2);
  });
});
