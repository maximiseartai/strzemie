import { describe, expect, it } from 'vitest';
import { analizuj, analizujPlyte, nowaPlyta, oparcieWModelu, oparcieWPlycie, probaModelu, rozpietosciPrzesel, zaprojektujStrzemiona, zbudujModel, type Plyta, type Projekt } from '../src/index.ts';
import { belkaNaPodporach, liniowe, losowe, policz, przegubowe, sila, swobodna, utwierdzona, wspornik } from './pomoc.ts';

const D_POD_H = 25 + 8 + 10;

const obliczeniowe = (q: number) => 1.35 * q;

const zeSwiatla = (ln: number, [t1, t2]: readonly [number, number], h: number, q: number): Projekt => {
  const L = ln + Math.min(h, t1) / 2000 + Math.min(h, t2) / 2000;

  return swobodna(L, [liniowe('g', 'G', q, 0, L)], (p) => {
    p.przekroj = { ksztalt: 'prostokat', b: 300, h };
    p.belka.podpory[0]!.szerokosc = t1;
    p.belka.podpory[1]!.szerokosc = t2;
  });
};

describe('siła w odległości d od lica, 6.2.1(8)', () => {
  it('na losowych belkach ze światła jest taka, jak z równowagi odcinka między licami', () => {
    const r = losowe(41);
    let szerokich = 0;

    for (let k = 0; k < 60; k++) {
      const [ln, h, q] = [r.miedzy(4, 8), r.z([300, 400, 500, 600]), r.miedzy(10, 60)];
      const t = [r.z([200, 300, 500, 800, 1200]), r.z([200, 300, 500, 800, 1200])] as const;
      const p = zeSwiatla(ln, t, h, q);
      const { model, analiza } = policz(p);
      const L = p.belka.dlugosc;
      const [aLewa, aPrawa] = t.map((v) => Math.min(h, v) / 2000) as [number, number];
      const d = (h - D_POD_H) / 1000;
      const wzor = [aLewa, aPrawa].map((a) => obliczeniowe(q) * (L / 2 - a - d));
      szerokich += Number(Math.max(...t) > h);
      expect(analiza.VEdMiarodajne[0], `belka ${k}`).toBeCloseTo(wzor[0]!, 4);
      expect(analiza.VEdMiarodajne.at(-1), `belka ${k}`).toBeCloseTo(wzor[1]!, 4);
      expect(zaprojektujStrzemiona({ model, analiza })!.miejsca.map((m) => m.VEdD), `belka ${k}`).toEqual(wzor.map((v) => expect.closeTo(v, 4)));
      expect(rozpietosciPrzesel(p)[0]!.ln, `belka ${k}`).toBeCloseTo(ln, 9);
    }

    expect(szerokich).toBeGreaterThan(30);
  });

  it('nad podporą pośrednią liczy się od lica leżącego o t/2 od osi, a w utwierdzeniu od przekroju z największym momentem', () => {
    const q = 40;
    const d = (500 - D_POD_H) / 1000;
    const dwa = belkaNaPodporach([0, 6, 12], 12, [liniowe('g', 'G', q, 0, 12)], (p) => { p.belka.podpory[1]!.szerokosc = 800; });
    const { model, analiza } = policz(dwa);
    expect(analiza.VEdMiarodajne[model.x.indexOf(6)]).toBeCloseTo(obliczeniowe(q) * (0.625 * 6 - 0.4 - d), 6);
    const w = policz(wspornik(2, [liniowe('g', 'G', q, 0, 2)], (p) => { p.belka.podpory[0]!.szerokosc = 400; }));
    expect(w.analiza.VEdMiarodajne[0]).toBeCloseTo(obliczeniowe(q) * (2 - d), 6);
  });
});

it('płyta ma oś w środku podpory, także na ścianie grubszej od niej, bo tak podaje ją rzut stropu', () => {
  const p = nowaPlyta();
  const [L, q, t, d] = [3, 8, 0.25, (120 - 20 - 4) / 1000];
  p.belka = { dlugosc: L, podpory: przegubowe([0, L], { szerokosc: 1000 * t }) };
  p.zbrojenie.prety = p.zbrojenie.prety.map((g) => ({ ...g, doX: L }));
  p.ciezarWlasny = false;
  p.obciazenia = [liniowe('g', 'G', q, 0, L)] as Plyta['obciazenia'];
  const w = analizujPlyte(p);

  if (!w.ok) throw new Error('płyta nie stoi');
  expect(oparcieWPlycie(p, p.belka.podpory[0]!).krawedzie_m).toEqual([-t / 2, t / 2]);
  expect(w.analiza.VEdMiarodajne[0]).toBeCloseTo(obliczeniowe(q) * (L / 2 - t / 2 - d), 6);
});

const OD_SZEROKOSCI_ZALEZY = new Set(['docisk', 'zakotwienieNaPodporze', 'zakotwienieWUtwierdzeniu', 'doprowadzeniePretow']);

it('podpora skrajna szersza niż wysokość belki nie zmienia sił ani nośności, gdy oś stoi w tym samym miejscu', () => {
  const r = losowe(7);

  for (let k = 0; k < 25; k++) {
    const [L, h] = [r.miedzy(4, 9), r.z([300, 450, 600])];
    const osie = r.los() < 0.5 ? [0, L] : [0, L / 2, L];

    const belka = (t: number) => belkaNaPodporach(osie, L, [liniowe('g', 'G', r2.q, 0, L), sila('P', 'A', 0.6 * L, r2.P)], (p) => {
      p.przekroj = { ksztalt: 'prostokat', b: 300, h };

      for (const s of [p.belka.podpory[0]!, p.belka.podpory.at(-1)!]) { s.szerokosc = t; s.zakotwienie = 500; }
    });

    const r2 = { q: r.miedzy(10, 40), P: r.miedzy(10, 100) };
    const [rowna, szersza] = [policz(belka(h)), policz(belka(2.5 * h))];

    const bezSzerokosci = ({ analiza: a }: typeof rowna) => ({
      sgn: a.sgn, VEd: a.VEdMiarodajne, wytezenia: a.wytezenia, stany: a.stany.quasiStala.rysa, sprawdzenia: a.sprawdzenia.filter((s) => !OD_SZEROKOSCI_ZALEZY.has(s.id)),
    });

    expect(bezSzerokosci(szersza), `belka ${k}`).toEqual(bezSzerokosci(rowna));
  }
});

it('światło kończy się w tych samych licach, z których statyka i nośność biorą siły', () => {
  const r = losowe(19);

  for (let k = 0; k < 60; k++) {
    const [a, b, c] = [r.miedzy(0, 1.5), r.miedzy(3, 6), r.miedzy(3, 6)];

    const p = belkaNaPodporach([a, a + b, a + b + c], a + b + c, [liniowe('g', 'G', 20, 0, a + b + c)], (q) => {
      for (const s of q.belka.podpory) { s.szerokosc = r.z([150, 300, 700, 1100]); s.zespolona = r.los() < 0.5; }
    });

    const model = zbudujModel(p);
    const [A, B, C] = p.belka.podpory.map((s) => oparcieWModelu(model, s));
    expect(rozpietosciPrzesel(p).map((q) => q.ln), `belka ${k}`).toEqual([expect.closeTo(B!.lico_m[-1] - A!.lico_m[1], 9), expect.closeTo(C!.lico_m[-1] - B!.lico_m[1], 9)]);

    for (const s of model.strefyPodpor) {
      const { lico_m } = oparcieWModelu(model, p.belka.podpory.find((q) => q.id === s.id)!);
      expect([s.od, s.do], `belka ${k}, podpora ${s.id}`).toEqual([expect.closeTo(lico_m[-1], 6), expect.closeTo(lico_m[1], 6)]);
    }
  }
});

const lustro = (p: Projekt): Projekt => {
  const L = p.belka.dlugosc;
  const odcinek = <T extends { odX: number; doX: number }>(g: T): T => ({ ...g, odX: L - g.doX, doX: L - g.odX });

  return {
    ...p, belka: { ...p.belka, podpory: p.belka.podpory.map((s) => ({ ...s, x: L - s.x })).toReversed() },
    zbrojenie: { ...p.zbrojenie, prety: p.zbrojenie.prety.map(odcinek), strzemiona: p.zbrojenie.strzemiona.map(odcinek) },
    obciazenia: p.obciazenia.map((o) => (o.rodzaj === 'sila' ? { ...o, x: L - o.x } : o.rodzaj === 'liniowe' ? { ...o, x1: L - o.x2, x2: L - o.x1, q1: o.q2, q2: o.q1 } : o)),
  };
};

it('belka i jej lustrzane odbicie mają te same wytężenia i pękają przy tym samym obciążeniu', () => {
  const r = losowe(3);

  for (let k = 0; k < 16; k++) {
    const L = r.miedzy(3, 7);

    const p = belkaNaPodporach([0, L], L, [liniowe('g', 'G', r.miedzy(15, 40), 0, L), sila('P', 'A', Math.round(r.miedzy(0.2, 0.8) * L * 100) / 100, r.miedzy(20, 150))], (q) => {
      q.belka.podpory = q.belka.podpory.map((s) => ({ ...(r.los() < 0.5 ? utwierdzona(s) : s), szerokosc: r.z([0, 250, 700]) }));
      q.zbrojenie.strzemiona[0]!.rozstaw = r.z([150, 300]);
    });

    const [a, b] = [p, lustro(p)].map((q) => {
      const w = analizuj(q);
      const proba = probaModelu(zbudujModel(q), { materialy: 'srednie' });

      if (!w.ok || !proba.ok) throw new Error('belka nie stoi');

      return { mnoznik: proba.proba.mnoznikGraniczny, scinanie: Math.max(...w.analiza.wytezenia.scinanie), zginanie: Math.max(...w.analiza.wytezenia.zginanie) };
    });

    for (const pole of ['mnoznik', 'scinanie', 'zginanie'] as const) expect(b![pole] / a![pole], `belka ${k}, ${pole}`).toBeCloseTo(1, 3);
  }
});
