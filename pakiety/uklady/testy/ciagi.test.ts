import { describe, expect, it } from 'vitest';
import { nowyProjekt, obwiedniaSgn, PARAMETRY_PL, zbudujModel } from '@strzemie/silnik';
import { przegubowe } from '../../silnik/testy/pomoc.ts';
import {
  belkaZUkladu, ciagPreta, przypadkiElementu, ramaWKombinacjach, skladKombinacji, skrajnaNaPrecie, wstawWezel, zestawienieRygli, zestawienieStop, zUklad,
  type ElementBelka, type Pret, type RamaWKombinacjach, type Uklad, type ZestawienieRygla,
} from '../src/index.ts';
import { losowaRama } from './losowa-rama.ts';
import { losowe, UTWIERDZENIE } from './pomoc.ts';

const policzona = (u: Uklad): RamaWKombinacjach => {
  const r = ramaWKombinacjach(u);

  if (!r.ok) throw new Error(r.uwagi[0]!.tresc);

  return r;
};

const dlugosc = (u: Uklad, id: string): number => {
  const p = u.prety.find((q) => q.id === id)!;
  const [a, b] = [p.od, p.do].map((w) => u.wezly.find((q) => q.id === w)!);

  return Math.hypot(b!.x - a!.x, b!.y - a!.y, b!.z - a!.z);
};

function zWezlamiWRyglach(u: Uklad, ziarno: number): Uklad {
  const r = losowe(ziarno);

  return u.prety.filter((p) => p.id.startsWith('Rygiel')).reduce((s, p, i) => {
    const pierwszy = wstawWezel(s, p.id, dlugosc(s, p.id) * r.miedzy(0.02, 0.6), `X${i}`);

    return r.los() < 0.5 ? pierwszy : wstawWezel(pierwszy, p.id, dlugosc(pierwszy, p.id) * r.miedzy(0.2, 0.9), `Y${i}`);
  }, u);
}

const silyStop = (r: RamaWKombinacjach) => zestawienieStop(r).flatMap((s) => s.zestawy.map((z) => z.sily.V));

const KOMORKI = ['ML', 'MP', 'Mmax', 'VL', 'VP', 'MLlico', 'MPlico'] as const satisfies readonly (keyof ZestawienieRygla)[];

describe('węzeł wstawiony w rygiel niczego nie zmienia', () => {
  it.each(Array.from({ length: 16 }, (_, i) => i + 1))('losowa rama %i: obwiednia, zestawienie i kombinacje zostają', (ziarno) => {
    const cala = losowaRama(ziarno, { przechyl: 'norma' });
    const podzielona = zWezlamiWRyglach(cala, ziarno);
    const [a, b] = [policzona(cala), policzona(podzielona)];
    expect(b.opis.map((o) => o.zrodlo.id)).toEqual(a.opis.map((o) => o.zrodlo.id));

    for (const stan of ['sgn', 'charakterystyczna', 'quasiStala'] as const) {
      const [rygle, poPodziale] = [zestawienieRygli(a, stan), zestawienieRygli(b, stan)];
      expect(poPodziale.map((w) => w.pret)).toEqual(rygle.map((w) => w.pret));
      rygle.forEach((w, i) => {
        const p = poPodziale[i]!;
        expect(p.prety.length).toBeGreaterThan(1);
        const skala = Math.max(...KOMORKI.map((k) => Math.abs(w[k]?.wartosc ?? 0)), 1);

        for (const k of KOMORKI) {
          expect(Math.abs((p[k]?.wartosc ?? 0) - (w[k]?.wartosc ?? 0)), `${stan}, ${w.pret}, ${k}`).toBeLessThan(1e-6 * skala);
          expect(Math.abs((p[k]?.razem.N ?? 0) - (w[k]?.razem.N ?? 0)), `${stan}, ${w.pret}, ${k}, N razem`).toBeLessThan(1e-5 * skala);
        }

        expect(p.Mmax.xOdPoczatkuRygla).toBeCloseTo(w.Mmax.x, 4);
      });
    }

    for (const p of cala.prety.filter((q) => q.id.startsWith('Słup'))) {
      for (const znak of [1, -1] as const) {
        const M = [a, b].map((r) => skrajnaNaPrecie(r, 'sgn', 'M', r.rama.model.numerPreta.get(p.id)!, znak).wartosc) as [number, number];
        expect(M[1]).toBeCloseTo(M[0], 5);
      }
    }

    silyStop(a).forEach((v, i) => expect(silyStop(b)[i]).toBeCloseTo(v, 5));
  });

  it('skład kombinacji nazywa cały rygiel, a nie jego kawałek', () => {
    const cala = losowaRama(3);
    const podzielona = zWezlamiWRyglach(cala, 3);
    const r = policzona(podzielona);
    const czesci = zestawienieRygli(r).flatMap((w) => skladKombinacji(r, w.Mmax.kombinacja)).flatMap((s) => (s.prety ? [s.prety] : []));
    expect(czesci.length).toBeGreaterThan(0);

    for (const prety of czesci) for (const id of prety) expect(ciagPreta(podzielona, id).every((q) => prety.includes(q))).toBe(true);
  });

  it('rygiel z trzech prętów jest jedną belką z tą samą obwiednią', () => {
    const { srodowisko: { wiekObciazenia: _, ...srodowisko }, zbrojenie } = nowyProjekt();

    for (const ziarno of [1, 2, 5, 8]) {
      const cala = losowaRama(ziarno, { przechyl: 'norma' });
      const podzielona = zWezlamiWRyglach(cala, ziarno);
      const L = dlugosc(cala, 'Rygiel A1');

      const obwiednia = (u: Uklad) => {
        const e: ElementBelka = { id: 'R', rodzaj: 'belka', prety: [...ciagPreta(u, 'Rygiel A1')], stalPodluzna: 'B500SP', stalStrzemion: 'B500SP', srodowisko, parametry: PARAMETRY_PL, zbrojenie: { ...zbrojenie, prety: zbrojenie.prety.map((p) => ({ ...p, odX: 0, doX: L })) } };
        const zElementem = zUklad.parse({ ...u, elementy: [e] });
        const belka = belkaZUkladu(zElementem, 'R');
        const model = zbudujModel({ ...belka, obciazenia: [], belka: { ...belka.belka, podpory: przegubowe([0, L]) } });

        return obwiedniaSgn(model, przypadkiElementu(zElementem, 'R', model));
      };

      const [a, b] = [obwiednia(cala), obwiednia(podzielona)];
      expect(b.Mmax.length).toBe(a.Mmax.length);
      a.Mmax.forEach((v, i) => expect(b.Mmax[i]).toBeCloseTo(v, 5));
      a.Mmin.forEach((v, i) => expect(b.Mmin[i]).toBeCloseTo(v, 5));
    }
  });
});

describe('gdzie rygiel się kończy', () => {
  const cala = losowaRama(2);
  const rygiel = cala.prety.find((p) => p.id.startsWith('Rygiel'))!.id;
  const podzielona = wstawWezel(cala, rygiel, dlugosc(cala, rygiel) / 2, 'X');
  const [pierwszy, drugi] = ciagPreta(podzielona, rygiel) as [string, string];
  const w = podzielona.wezly.find((q) => q.id === 'X')!;
  const zmieniony = (id: string, zmiana: Partial<Pret>): Uklad => ({ ...podzielona, prety: podzielona.prety.map((p) => (p.id === id ? { ...p, ...zmiana } : p)) });
  const zPretem = (dy: number, dx = 0): Uklad => ({ ...podzielona, wezly: [...podzielona.wezly, { id: 'Y', x: w.x + dx, y: w.y + dy, z: 0 }], prety: [...podzielona.prety, { id: 'nowy', od: 'X', do: 'Y', przekroj: 'slup', material: 'beton' }] });

  it('biegnie przez goły węzeł i przez węzeł, na którym stoi słup wyższego piętra', () => {
    expect(ciagPreta(podzielona, drugi)).toEqual([pierwszy, drugi]);
    expect(ciagPreta(zPretem(3), pierwszy)).toEqual([pierwszy, drugi]);
  });
  it('kończy się na słupie pod spodem, na zastrzale, na podporze, na przegubie i tam, gdzie zmienia się przekrój', () => {
    const przypadki = {
      słup: zPretem(-3), zastrzał: zPretem(-1, 1), przegub: zmieniony(drugi, { koniecOd: { obrot: 'wolny' } }), przekrój: zmieniony(drugi, { przekroj: 'slup' }),
      podpora: { ...podzielona, wezly: podzielona.wezly.map((q) => (q.id === 'X' ? { ...q, podpora: UTWIERDZENIE } : q)) },
      załamanie: { ...podzielona, wezly: podzielona.wezly.map((q) => (q.id === 'X' ? { ...q, y: q.y + 0.1 } : q)) },
    } satisfies Record<string, Uklad>;

    for (const [co, u] of Object.entries(przypadki)) expect(ciagPreta(u, pierwszy), co).toEqual([pierwszy]);
  });
});
