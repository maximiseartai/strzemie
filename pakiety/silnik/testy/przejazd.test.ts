/** Przejazd ma setki ustawień. Skróty, które je przyspieszają, muszą dawać te same liczby co rozwiązanie każdego ustawienia osobno. */
import { describe, expect, it } from 'vitest';
import { analizuj, przypadkiPodstawowe, PRZEKROJE_DOMYSLNE, PRZYKLADY, zbudujModel, type Projekt } from '../src/index.ts';
import { rozwiazZeSztywnoscia, type Przypadek } from '../src/statyka/belka.ts';
import { najgorszyUkladStanu, obwiedniaSgn } from '../src/statyka/kombinacje.ts';
import { belkaNaPodporach, liniowe, losowe } from './pomoc.ts';
import { limitCzasu } from './szybkosc.ts';

const suwnica = PRZYKLADY.find((p) => p.id === 'B6')!.projekt;

function losowyPrzejazd(r: ReturnType<typeof losowe>): Projekt {
  const przesla = Array.from({ length: r.z([1, 2, 3]) }, () => r.z([4, 6, r.miedzy(3, 7)]));
  const osie = przesla.reduce<number[]>((t, l) => [...t, t.at(-1)! + l], [0]);
  const L = osie.at(-1)! + r.z([0, 1.3]);
  return belkaNaPodporach(osie, L, [liniowe('g', 'G', 5, 0, L), {
    id: 'v', nazwa: 'v', dzialanie: 'suwnica', rodzaj: 'pojazd', x: 0.5, przejazd: true,
    // Rozstaw równy wielokrotności oczka powtarza ustawienia, a dowolny stawia oś między stacjami.
    osie: [0, r.z([L / 10, L / 2, r.miedzy(0.01, 2)])].map((dx) => ({ dx, P: r.miedzy(20, 90) })), ...(r.los() < 0.7 && { poziome: { H: r.miedzy(1, 9), ramie: 80 } }),
  }], (p) => {
    p.przekroj = r.z([PRZEKROJE_DOMYSLNE.prostokat, PRZEKROJE_DOMYSLNE.teowy, { ...PRZEKROJE_DOMYSLNE.katowy, usztywniony: false }]);
    if (r.los() < 0.3) p.belka.obrot = r.miedzy(-15, 15);
    p.belka.podpory.forEach((q, i) => { q.blokujeSkrecanie = i === 0 || r.los() < 0.7; });
  });
}

describe('przejazd', () => {
  it('każde ustawienie ma dokładnie te siły, ugięcia i reakcje, które daje rozwiązanie go osobno', () => {
    const r = losowe(6);
    for (const p of [suwnica, ...Array.from({ length: 8 }, () => losowyPrzejazd(r))]) {
      const model = zbudujModel(p);
      const w = przypadkiPodstawowe(model);
      if (!w.ok) throw new Error(w.blad.opis);
      const EI = new Float64Array(model.x.length).fill(model.beton.Ecm * model.geometria.I * 1e-9);
      // Co siódmy przypadek, więc trafiają się oba zwroty i obie strony osi.
      for (let k = 0; k < w.wartosc.length; k += 7) {
        const osobno = rozwiazZeSztywnoscia(model, w.wartosc.map((_, j) => Number(j === k)), EI);
        if (!osobno.ok) throw new Error(osobno.blad.opis);
        const [a, b] = [w.wartosc[k]!, osobno.wartosc];
        for (const t of ['M', 'V', 'T'] as const) a.sily[t].forEach((v, i) => expect(v === b.sily[t][i], `${p.nazwa}, przypadek ${k}, ${t}[${i}]`).toBe(true));
        for (const t of ['M', 'V'] as const) a.sily.bok?.[t].forEach((v, i) => expect(v === b.sily.bok![t][i], `${p.nazwa}, przypadek ${k}, bok ${t}[${i}]`).toBe(true));
        a.ugiecie.forEach((v, i) => expect(v === b.ugiecie[i]).toBe(true));
        a.reakcje.forEach((q, i) => expect([q.R, q.M, q.T].every((v, j) => v === [b.reakcje[i]!.R, b.reakcje[i]!.M, b.reakcje[i]!.T][j])).toBe(true));
      }
    }
  });

  it('obwiednia to największy skutek po układach, każdy szukany osobno', () => {
    const r = losowe(16);
    for (let k = 0; k < 5; k++) {
      const model = zbudujModel(losowyPrzejazd(r));
      const w = przypadkiPodstawowe(model);
      if (!w.ok) throw new Error(w.blad.opis);
      const o = obwiedniaSgn(model, w.wartosc);
      for (let i = 0; i < model.x.length; i += 23) {
        const naj = (skutek: (p: Przypadek) => number) => najgorszyUkladStanu(model, w.wartosc, 'sgn', w.wartosc.map(skutek)).skutek;
        expect(o.Mmax[i]!).toBeCloseTo(naj((p) => p.sily.M[i]!), 9);
        expect(o.Vmin[i]!).toBeCloseTo(-naj((p) => -p.sily.V[i]!), 9);
        expect(o.Tmax[i]!).toBeCloseTo(naj((p) => p.sily.T[i]!), 9);
        if (o.bok) expect(o.bok.Mmin[i]!).toBeCloseTo(-naj((p) => -p.sily.bok!.M[i]!), 9);
      }
    }
  });

  it('belka pod suwnicę liczy się w jednej klatce ekranu, do 16 ms', { retry: 2 }, () => {
    for (let i = 0; i < 15; i++) analizuj(suwnica);
    const czasy = Array.from({ length: 15 }, () => {
      const t = performance.now();
      analizuj(suwnica);
      return performance.now() - t;
    });
    expect(Math.min(...czasy)).toBeLessThan(limitCzasu(16));
  });
});
