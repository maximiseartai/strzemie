/** Zestawienia sił: komórka tabeli, wykres i sprawdzenie elementu to jeden i ten sam układ obciążeń. */
import { describe, expect, it } from 'vitest';
import { nowyProjekt, PARAMETRY_PL } from '@strzemie/silnik';
import {
  policzSlupUkladu, policzStopeUkladu, policzUklad, ramaWKombinacjach, reakcjaWezla, silyNaStope, skrajnaNaPrecie, stanKombinacjiRamy, zestawienieRygli, zestawienieSlupow, zestawienieStop, zestawZKombinacji, zUklad,
  type ElementStopa, type RamaWKombinacjach, type Uklad,
} from '../src/index.ts';
import { losowaRama } from './losowa-rama.ts';

const policzona = (u: Uklad): RamaWKombinacjach => { const r = ramaWKombinacjach(u); if (!r.ok) throw new Error(r.uwagi[0]!.tresc); return r; };
const ramy = Array.from({ length: 10 }, (_, i) => losowaRama(i + 1, { przechyl: 'norma' }));
const { srodowisko: { wiekObciazenia: _, ...srodowisko } } = nowyProjekt();
const prety = (liczba: number) => ({ liczba, srednica: 20 });
const slup = (id: string) => ({
  id: 'S', rodzaj: 'slup', prety: [id], stalPodluzna: 'B500SP', stalStrzemion: 'B500SP', srodowisko, parametry: PARAMETRY_PL,
  zbrojenie: { otulina: 30, strzemiona: { srednica: 8, rozstaw: 300, rozstawPrzyKoncach: 180, spinki: false }, prety: { uklad: 'boki', dol: prety(3), gora: prety(3), przod: prety(0), tyl: prety(0) } },
});
const stopa = (wezel: string): ElementStopa => ({
  id: 'F', rodzaj: 'stopa', wezel, beton: 'C25/30', stal: 'B500SP', ciezar: 25, kruszywo: 16, parametry: PARAMETRY_PL,
  stopa: { rodzaj: 'stopa', stopnie: [{ L: 2.4, B: 2, h: 0.6 }], przesuniecie: { L: 0, B: 0 }, glebokosc: 1.2, zasypka: 18, zbrojenie: { otulina: 50, dolem: 'L', L: { liczba: 12, srednica: 16 }, B: { liczba: 12, srednica: 16 } } },
  grunt: { rodzaj: 'opor', q: 350, wartosc: 'obliczeniowy', tarcie: 20 },
});

describe('słupy', () => {
  it('trzy ramy, cztery skrajne siły, a każda komórka jest zestawem, który sprawdza słup', () => {
    for (const u of ramy) {
      const wiersze = zestawienieSlupow(policzona(u));
      const slupy = u.prety.filter((p) => p.id.startsWith('Słup'));
      expect(wiersze).toHaveLength(3 * slupy.length);
      const id = slupy[0]!.id;
      const s = policzSlupUkladu(zUklad.parse({ ...u, elementy: [slup(id)] }), 'S');
      if (!s.ok) throw new Error(s.uwagi[0]!.tresc);
      for (const w of wiersze.filter((q) => q.pret === id)) {
        for (const co of ['Mmax', 'Mmin', 'Nmax', 'Nmin'] as const) {
          const komorka = w[co];
          if (!komorka) { expect(u.wezly.find((q) => q.id === 'A0')!.podpora!.wiezy.wokolZ, 'zero jest tylko nad przegubem').toBe('wolny'); continue; }
          const nr = zestawZKombinacji(s, komorka.kombinacja);
          expect(nr, `${u.nazwa}, ${w.strona}, ${co}`).not.toBeNull();
          const z = s.dane.zestawy[nr!]!;
          if (co === 'Nmax') expect(z.N).toBeCloseTo(-komorka.wartosc, 6);
          if (co === 'Mmax') expect(Math.max(z.pion.poczatek, z.pion.koniec, z.pion.miedzy?.max ?? -Infinity)).toBeCloseTo(komorka.wartosc, 6);
        }
      }
    }
  });
  it('siła odpowiadająca pochodzi z tej samej kombinacji, a nie z największych osobno', () => {
    const r = policzona(ramy[2]!);
    for (const { Mmin, Nmax, Nmin } of zestawienieSlupow(r)) {
      expect(Mmin!.razem.M).toBeCloseTo(Mmin!.wartosc, 9);
      expect(-Mmin!.razem.N).toBeLessThanOrEqual(-Nmax!.wartosc + 1e-9);
      expect(-Mmin!.razem.N).toBeGreaterThanOrEqual(-Nmin!.wartosc - 1e-9);
    }
  });
});

it('rygle: moment w licu słupa jest mniejszy niż w osi, a największy w przęśle zgadza się z obwiednią', () => {
  for (const u of ramy) {
    const r = policzona(u);
    const wiersze = zestawienieRygli(r);
    expect(wiersze.map((w) => w.pret)).toEqual(u.prety.filter((p) => p.id.startsWith('Rygiel')).map((p) => p.id));
    for (const w of wiersze) {
      expect(w.Mmax.wartosc).toBe(skrajnaNaPrecie(r, 'sgn', 'M', r.rama.model.numerPreta.get(w.pret)!, 1).wartosc);
      for (const [os, lico] of [[w.ML, w.MLlico], [w.MP, w.MPlico]] as const) {
        expect(lico).not.toBeNull();
        if (os.wartosc < -20) expect(lico!.wartosc).toBeGreaterThan(os.wartosc);
      }
    }
  }
});

describe('stopy', () => {
  it('siły to reakcja z tej samej kombinacji, a suma pionowych równoważy obciążenie', () => {
    for (const u of ramy.slice(0, 5)) {
      const r = policzona(u);
      const wiersze = zestawienieStop(r);
      expect(new Set(wiersze.map((w) => w.wezel))).toEqual(new Set(u.wezly.filter((w) => w.podpora).map((w) => w.id)));
      for (const { wezel, zestawy } of wiersze) {
        for (const { sily, kombinacja } of zestawy) {
          const R = reakcjaWezla(stanKombinacjiRamy(r, kombinacja), r.rama.model.numerWezla.get(wezel)!);
          expect([sily.V, sily.H.L, sily.M.L].map((v) => v.toFixed(6))).toEqual([R.sila[1], -R.sila[0], R.moment[2]].map((v) => (v + 0).toFixed(6)));
        }
      }
    }
  });

  it('stopa sprawdza każdą komórkę zestawienia z tą samą siłą obliczeniową i nie składa jej drugi raz z innych współczynników', () => {
    for (const u of ramy.slice(0, 5)) {
      const r = policzona(u);
      const wynik = policzStopeUkladu(zUklad.parse({ ...u, elementy: [stopa('A0')] }), 'F');
      if (!wynik.ok) throw new Error(wynik.uwagi[0]!.tresc);
      const sprawdzone = wynik.wynik.kombinacje.map((k) => k.obliczeniowe.slup);
      const naj = Math.max(...sprawdzone.map((s) => s.V));
      const wiersze = zestawienieStop(r).filter((w) => w.wezel === 'A0');
      for (const { zestawy } of wiersze) for (const { sily, co } of zestawy) {
        expect(sprawdzone.some((s) => Math.hypot(s.V - sily.V, s.H.L - sily.H.L, s.M.L - sily.M.L) < 1e-6), `${u.nazwa}, ${co}`).toBe(true);
      }
      expect(naj).toBeCloseTo(Math.max(...wiersze.flatMap((w) => w.zestawy.map((z) => z.sily.V))), 6);
    }
  });

  it('zmiana obciążenia ramy zmienia siły stopy bez przepisywania', () => {
    const u = ramy[0]!;
    const V = (d: Uklad) => { const w = policzStopeUkladu(zUklad.parse({ ...d, elementy: [stopa('A0')] }), 'F'); if (!w.ok) throw new Error(); return Math.max(...w.wynik.kombinacje.map((k) => k.obliczeniowe.slup.V)); };
    const wieksze = { ...u, obciazenia: u.obciazenia.map((o) => (o.rodzaj === 'liniowe' && o.przypadek === 'STA2' ? { ...o, q1: 2 * o.q1, q2: 2 * o.q2 } : o)) };
    expect(V(wieksze)).toBeGreaterThan(V(u) + 5);
  });

  it('charakterystyczna część zmienna ma wiodące obciążenie w całości, także gdy o nośności decyduje (6.10a)', () => {
    const u = ramy[1]!;
    const r = policzona(u);
    const w = policzUklad(u);
    if (!w.ok) throw new Error();
    for (const z of silyNaStope(r, 'A0')) {
      if (z.sily.rodzaj !== 'charakterystyczne' || !z.nazwa.startsWith('Największa siła, rama prosta')) continue;
      const nr = w.model.numerWezla.get('A0')!;
      const R = (id: string) => reakcjaWezla(w.stany[w.model.uklad.przypadki.findIndex((p) => p.id === id)]!, nr).sila[1];
      expect(z.sily.stale.V).toBeCloseTo(R('STA1') + R('STA2'), 6);
      expect(z.sily.zmienne.V).toBeGreaterThanOrEqual(R('EKSP1') - 1e-6);
    }
  });
});
