/** Kroki dla studenta: każde równanie, które wypisujemy, musi się zgadzać, a siły muszą być te same co z układu równań. */
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import type { Krok } from '@strzemie/silnik';
import { krokiUkladu, policzUklad, przekrojRittera, rachunek, zbudujGotowy, type Policzony, type RodzajKratownicy, type Rozdzial } from '../src/index.ts';
import { HAK, p, policz, PRZEGUB, stoi, uklad, w, WALEK } from './pomoc.ts';
import { losowyUklad } from './losowy-uklad.ts';

const rozdzial = (r: Rozdzial[], id: Rozdzial['id']) => r.find((q) => q.id === id)!;
const kroki = (r: Rozdzial) => r.czesci.flatMap((c) => c.kroki);

/** Liczy zapisane równanie z podstawioną niewiadomą, tak jak zrobiłby to student z kalkulatorem. */
function lewaStrona(k: Krok): number {
  const wzor = k.podstawienie.replace(/ = 0$/, '').replaceAll(k.symbol, `(${k.wynik})`).replaceAll('{,}', '.').replaceAll(String.raw`\cdot`, '*');
  if (!/^[-+*(). \de]+$/.test(wzor)) throw new Error(`Niezrozumiałe równanie: ${k.podstawienie}`);
  return Number(runInNewContext(wzor.replace(/-\s*\(?-/g, (m) => (m.includes('(') ? '-(-' : '+'))));
}
const skalaRownania = (k: Krok) => Math.max(1, ...[...k.podstawienie.matchAll(/\d+(?:\{,\}\d+)?/g)].map((m) => Number(m[0].replace('{,}', '.'))));

describe('kratownice', () => {
  const lista = (['pratt', 'howe', 'warren', 'trojkatna'] as RodzajKratownicy[]).flatMap((rodzaj) => [4, 7].map((pola) => ({ rodzaj, pola, s: stoi(zbudujGotowy('kratownica', { rodzaj, pola, rozpietosc: 17, wysokosc: 2.3, sila: 13 })) })));

  it('metoda węzłów znajduje siły we wszystkich prętach', () => {
    for (const { s } of lista) {
      const r = rozdzial(krokiUkladu(s.wynik), 'metodaWezlow');
      expect(r.uwaga).toBeNull();
      const wszystkie = kroki(r);
      expect(wszystkie).toHaveLength(s.wynik.model.prety.length);
      for (const k of wszystkie) {
        const id = k.nazwa!.replace('Pręt ', '');
        expect(k.wynik, id).toBeCloseTo(s.od(id, 'N'), 5);
        // Mnożniki są zapisane do trzech cyfr po przecinku, siły do dwóch.
        expect(Math.abs(lewaStrona(k)), `${id}: ${k.podstawienie}`).toBeLessThan(0.004 * skalaRownania(k));
      }
    }
  });

  it('Ritter daje tę samą siłę w każdym pręcie, który da się przeciąć', () => {
    for (const { rodzaj, pola, s } of lista) {
      const r = rachunek(s.wynik);
      let przeciete = 0;
      for (const { dane: { id } } of s.wynik.model.prety) {
        const c = przekrojRittera(r, id);
        if ('powod' in c) continue;
        przeciete++;
        const [k] = c.czesc.kroki;
        expect(c.ciecie[0]).toBe(id);
        expect(k!.wynik, `${rodzaj} ${pola}, ${id}: ${k!.podstawienie}`).toBeCloseTo(s.od(id, 'N'), 5);
        expect(Math.abs(lewaStrona(k!)), k!.podstawienie).toBeLessThan(0.006 * skalaRownania(k!));
      }
      expect(przeciete).toBeGreaterThan(0.6 * s.wynik.model.prety.length);
    }
  });

  it('zapis dla jednego pręta czyta się jak z zeszytu', () => {
    const s = stoi(zbudujGotowy('kratownica', { rodzaj: 'pratt', pola: 4, rozpietosc: 12, wysokosc: 3, sila: 20 }));
    const c = przekrojRittera(rachunek(s.wynik), 'D2');
    if ('powod' in c) throw new Error(c.powod);
    expect(c.ciecie).toEqual(['D2', 'G2', 'K2']);
    expect(c.punkt).toEqual({ x: 3, y: 3 });
    expect(c.czesc.kroki[0]).toMatchObject({
      symbol: 'N_{D2}', wynik: expect.closeTo(30, 6), wzor: String.raw`\sum M_{7} = 0`,
      opis: 'Pręt rozciągany. Pręty G2 i K2 przecinają się w węźle 7, więc w sumie momentów względem niego ich siły wypadają.',
    });
  });

  it('gdy metoda nie pasuje, mówi dlaczego', () => {
    const wynik = (u: ReturnType<typeof uklad>) => krokiUkladu(policz(u)).find((r) => r.id === 'metodaWezlow')?.uwaga;
    const osiowy = { praca: 'osiowa' } as const;
    const trojkat = { wezly: [w('A', 0, 0, PRZEGUB), w('B', 4, 0, WALEK), w('C', 2, 3)], prety: [p('1', 'A', 'B', osiowy), p('2', 'A', 'C', osiowy), p('3', 'B', 'C', osiowy)], typy: [{ EA: 1000 }] };
    expect(wynik(uklad({ ...trojkat, obciazenia: [{ rodzaj: 'sila', prety: ['1'], x: 1, P: 5 }] }))).toMatch(/^Część obciążeń leży na prętach/);
    expect(wynik(uklad({ ...trojkat, wezly: [w('A', 0, 0, PRZEGUB), w('B', 4, 0, PRZEGUB), w('C', 2, 3)] }))).toMatch(/^Kratownica jest statycznie niewyznaczalna/);
    expect(wynik(zbudujGotowy('ramaPortalowa'))).toBeUndefined();
  });
});

describe('równowaga', () => {
  const uklady = [
    ...[false, true].flatMap((przestrzen) => [false, true].flatMap((kratownica) => Array.from({ length: 40 }, (_, i) => losowyUklad(i + 1, { przestrzen, kratownica })))),
    zbudujGotowy('ramaPortalowa'), zbudujGotowy('ramaWielopietrowa', { ramy: 2 }), zbudujGotowy('ruszt', { skrzyzowania: 'oparte' }),
  ].flatMap((u): Policzony[] => { const v = policzUklad(u); return v.ok && v.stany.every((s) => s.ruch.every((q) => Math.abs(q) < 5)) ? [v] : []; });

  it('sumy sił i momentów całości i każdego węzła dają zero', () => {
    expect(uklady.length).toBeGreaterThan(60);
    for (const wynik of uklady) {
      const r = krokiUkladu(wynik);
      for (const id of ['calosc', 'wezly'] as const) {
        for (const c of rozdzial(r, id).czesci) for (const k of c.kroki) expect(k.wynik, `${wynik.model.uklad.nazwa}, ${c.nazwa}: ${k.podstawienie}`).toBe(0);
      }
    }
  });

  it('stopień niewyznaczalności: wypisany wzór daje tę samą liczbę', () => {
    for (const wynik of uklady) {
      const [k] = rozdzial(krokiUkladu(wynik), 'wyznaczalnosc').czesci[0]!.kroki;
      expect(lewaStrona({ ...k!, symbol: '@' }), k!.podstawienie).toBe(k!.wynik);
      expect(k!.wynik).toBe(wynik.wyznaczalnosc.stopien);
    }
  });

  it('wzór i zdanie dla ramy trójprzegubowej i dla kratownicy', () => {
    const rama = policz(uklad({ wezly: [w('A', 0, 0, PRZEGUB), w('B', 0, 4), w('C', 6, 4), w('D', 6, 0, PRZEGUB)], prety: [p('1', 'A', 'B'), p('2', 'B', 'C', { koniecOd: HAK }), p('3', 'D', 'C')] }));
    const [k] = rozdzial(krokiUkladu(rama), 'wyznaczalnosc').czesci[0]!.kroki;
    expect(k).toMatchObject({ wzor: 'n = 3p + r - 3w - s', podstawienie: String.raw`3 \cdot 3 + 4 - 3 \cdot 4 - 1`, wynik: 0, nazwa: 'Statycznie wyznaczalny' });
    const [q] = rozdzial(krokiUkladu(policz(zbudujGotowy('kratownica'))), 'wyznaczalnosc').czesci[0]!.kroki;
    expect(q).toMatchObject({ wzor: 'n = p + r - 2w', wynik: 0 });
  });
});
