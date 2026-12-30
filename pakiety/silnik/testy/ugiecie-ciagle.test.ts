/** Ugięcie zarysowanej belki ciągłej: momenty nad podporami muszą pasować do sztywności, która zmienia się po długości. */
import { describe, expect, it } from 'vitest';
import { ugiecieWCzasie, zbudujModel, type Model, type Projekt } from '../src/index.ts';
import { polaStanu } from '../src/sgu/index.ts';
import { przypadkiPodstawowe } from '../src/statyka/belka.ts';
import { zlozStan } from '../src/statyka/kombinacje.ts';
import { belkaNaPodporach, liniowe, losowe, policz, zBledow } from './pomoc.ts';

/**
 * Ugięcie belki dwuprzęsłowej policzone wprost: moment nad podporą szukany połowieniem, aż obroty obu przęseł się zrównają. Z silnika pochodzi tylko
 * krzywizna przekroju pod danym momentem.
 */
function wprost(model: Model, M0: Float64Array, Mrys: Float64Array[]): Float64Array {
  const { x, projekt } = model;
  const n = x.length;
  const [, srodek] = projekt.belka.podpory.map((p) => p.x) as [number, number, number];
  const L = x[n - 1]!;
  const zera = new Float64Array(n);
  /** Obrót nad podporą środkową od lewego i prawego przęsła i ugięcie, gdy moment nad nią zmieni się o `X`. */
  const licz = (X: number) => {
    const M = M0.map((m, i) => m + X * (x[i]! <= srodek ? x[i]! / srodek : (L - x[i]!) / (L - srodek)));
    const { krzywizna: k } = polaStanu(model, { M, V: zera, T: zera }, 'quasiStala', { Mrys, zakres: 'ugiecie' });
    const w = new Float64Array(n);
    const obroty = [[0, srodek], [srodek, L]].map(([a, b], nr) => {
      const od = nr === 0 ? 0 : x.findLastIndex((v) => v === a);
      const dokad = nr === 0 ? x.indexOf(b!) : n - 1;
      let [obrot, ugiecie] = [0, 0];
      const fi = [0];
      for (let i = od; i < dokad; i++) {
        const h = x[i + 1]! - x[i]!;
        ugiecie += obrot * h - (h * h * (2 * k[i]! + k[i + 1]!)) / 6;
        obrot -= (h * (k[i]! + k[i + 1]!)) / 2;
        w[i + 1] = ugiecie;
        fi.push(obrot);
      }
      const poczatek = -ugiecie / (b! - a!);
      for (let i = od; i <= dokad; i++) w[i] = (i === od ? 0 : w[i]!) + poczatek * (x[i]! - a!);
      return nr === 0 ? poczatek + fi.at(-1)! : poczatek;
    });
    return { roznica: obroty[0]! - obroty[1]!, w };
  };
  const skala = 2 * M0.reduce((m, v) => Math.max(m, Math.abs(v)), 1);
  let [a, b] = [-skala, skala];
  const rosnie = licz(b).roznica > licz(a).roznica;
  for (let i = 0; i < 60; i++) {
    const c = (a + b) / 2;
    if (licz(c).roznica > 0 === rosnie) b = c;
    else a = c;
  }
  return licz((a + b) / 2).w.map((v) => v * 1000);
}

describe('ugięcie belki ciągłej', () => {
  it('belka z4038: trzecie przęsło ugina się o 2,6 mm, a nie o 2,1', () => {
    const { jedno } = policz(zBledow('ugiecie-ciagle'));
    // Niezależny rachunek w Pythonie: ζ, skurcz i pełzanie w 600 punktach przęsła, momenty nad podporami metodą Newtona.
    for (const [nr, w] of [[1, 17.23], [2, 4.2], [3, 2.578]] as const) expect(jedno(`sgu-ugiecie-${nr}`).wartosc / w, `przęsło ${nr}`).toBeCloseTo(1, 1.7);
    expect(jedno('sgu-ugiecie-3').wartosc).toBeGreaterThan(2.5);
  });

  it('30 losowych belek dwuprzęsłowych: to samo co szukanie momentu nad podporą wprost', () => {
    const r = losowe(38);
    let zarysowanych = 0;
    for (let k = 0; k < 30; k++) {
      const [L1, L2] = [Math.round(r.miedzy(3, 8) * 10) / 10, Math.round(r.miedzy(3, 8) * 10) / 10];
      const L = Math.round((L1 + L2) * 10) / 10;
      const model = zbudujModel(belkaNaPodporach([0, L1, L], L, [liniowe('g', 'G', r.miedzy(10, 35), 0, L)], (p: Projekt) => {
        p.przekroj = r.los() < 0.4 ? { ksztalt: 'teowy', bw: 300, h: 450, bf: 900, hf: 100, polka: 'gora' } : { ksztalt: 'prostokat', b: 300, h: r.z([400, 500]) };
        p.zbrojenie.prety.forEach((g) => { g.liczba = r.z([2, 3, 5]); g.srednica = r.z([16, 20]); });
      }));
      const statyka = przypadkiPodstawowe(model);
      if (!statyka.ok) throw new Error(statyka.blad.opis);
      const { sily } = zlozStan(statyka.wartosc, statyka.wartosc.map(() => 1));
      const pola = polaStanu(model, sily, 'quasiStala', { Mrys: [sily.M], zakres: 'ugiecie' });
      zarysowanych += Number(pola.zarysowany.includes(1));
      const w = wprost(model, sily.M, [sily.M]);
      const naj = (t: Float64Array) => t.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
      pola.ugiecie.forEach((v, i) => expect(Math.abs(v - w[i]!), `belka ${k}, x = ${model.x[i]}`).toBeLessThan(0.03 * naj(w)));
    }
    expect(zarysowanych).toBeGreaterThan(20);
  });
});

describe('kształt belki w czasie', () => {
  it('w każdej chwili przechodzi przez podpory i przez ugięcie, które podaje przebieg', () => {
    const r = losowe(10);
    const belki = [zBledow('ugiecie-ciagle'), ...Array.from({ length: 6 }, () => belkaNaPodporach([0, 5], r.z([5, 6.5]), [liniowe('g', 'G', r.miedzy(5, 30), 0, 5), liniowe('q', 'A', r.miedzy(5, 20), 0, 5)]))];
    for (const p of belki) {
      const w = policz(p);
      const { czasy, czesci } = ugiecieWCzasie(w)!;
      for (const c of czesci) {
        expect(c.ksztalt).toHaveLength(czasy.length);
        const i = w.model.x.findIndex((x) => x >= c.x - 1e-9);
        c.ksztalt!.forEach((k, t) => {
          expect(k).toHaveLength(w.model.x.length);
          for (const q of p.belka.podpory) expect(Math.abs(k[w.model.x.indexOf(q.x)]!)).toBeLessThan(1e-9);
          expect(Math.abs(k[i]!)).toBeCloseTo(Math.abs(c.w[t]!), 9);
        });
      }
    }
  });

  it('belka zginana też w bok ma dwa kształty', () => {
    const p = belkaNaPodporach([0, 6], 6, [liniowe('g', 'G', 15, 0, 6), { ...liniowe('w', 'G', 5, 0, 6), kat: 90 } as Projekt['obciazenia'][number]]);
    const c = ugiecieWCzasie(policz(p))!.czesci[0]!;
    c.w.forEach((v, t) => {
      const i = policz(p).model.x.findIndex((x) => x >= c.x - 1e-9);
      expect(Math.hypot(c.ksztalt![t]![i]!, c.ksztaltBok![t]![i]!)).toBeCloseTo(Math.abs(v), 9);
    });
  });
});
