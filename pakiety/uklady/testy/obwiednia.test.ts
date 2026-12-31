/** Obwiednia ramy wybrana wprost i ta sama wypisana kombinacja po kombinacji, a potem te same siły w ryglu i w słupie. */
import { describe, expect, it } from 'vitest';
import { analizuj, nowyProjekt, obwiedniaSgn, PARAMETRY_PL, zbudujModel, type Parametry } from '@strzemie/silnik';
import { przegubowe } from '../../silnik/testy/pomoc.ts';
import { stanyPrzechylu } from '../src/imperfekcje.ts';
import {
  belkaZUkladu, miejscePreta, mnoznikiElementu, obwiedniaRamy, policzSlupUkladu, policzUklad, przechylRamy, ramaWKombinacjach, silyOdpowiadajace, skrajnaNaPrecie, skrajnaWMiejscu, stanKombinacjiRamy, wykresPreta, zUklad,
  type ElementBelka, type ElementSlup, type RamaWKombinacjach, type SilaPreta, type Stan, type Uklad,
} from '../src/index.ts';
import { silyBezOdmowy } from './pomoc.ts';
import { losowaRama, wypisz } from './losowa-rama.ts';

const SILY = ['M', 'V', 'N'] as const;
const ramy = Array.from({ length: 24 }, (_, i) => i + 1);
const policzona = (u: Uklad, przechyl?: 'norma' | 'zajecia' | null): RamaWKombinacjach => { const r = ramaWKombinacjach(u, undefined, przechyl); if (!r.ok) throw new Error(r.uwagi[0]!.tresc); return r; };

/** Ta sama rama, w której każda część użytkowego jest własnym przypadkiem, wpisanym ręcznie. */
function naCzesci(u: Uklad): { uklad: Uklad; czesci: string[] } {
  const czesci = u.obciazenia.filter((o) => o.przypadek === 'EKSP1').map((o) => o.id);
  return {
    czesci, uklad: {
      ...u, przypadki: [...u.przypadki.filter((p) => p.id !== 'EKSP1').map((p) => { const bez = { ...p }; delete bez.grupa; return bez; }), ...czesci.map((id) => ({ id, nazwa: id, dzialanie: 'B' as const }))],
      obciazenia: u.obciazenia.map((o) => (o.przypadek === 'EKSP1' ? { ...o, przypadek: o.id } : o)),
    },
  };
}

/** Skrajne wartości w każdej stacji pręta ze wszystkich wypisanych kombinacji. */
function wypisana(u: Uklad, nr: number, sila: (typeof SILY)[number], gestosc: number, przechyl: 'norma' | 'zajecia' | null, parametry: Parametry = PARAMETRY_PL) {
  const { uklad, czesci } = naCzesci(u);
  const w = policzUklad(uklad);
  if (!w.ok) throw new Error();
  const krzywa = przechyl && stanyPrzechylu(w, przechylRamy(w.model, przechyl)!, 'x');
  const wykres = (stan: Stan) => wykresPreta(w, stan, nr, gestosc).sily[sila];
  const { x } = wykresPreta(w, w.stany[0]!, nr, gestosc);
  const proste = w.stany.map(wykres);
  const dodatki = krzywa ? krzywa.map(wykres) : null;
  const [min, max] = [new Float64Array(x.length).fill(Infinity), new Float64Array(x.length).fill(-Infinity)];
  const kombinacje = wypisz(u, czesci, parametry);
  for (const { mnozniki } of kombinacje) {
    const c = uklad.przypadki.map((p) => mnozniki[p.id] ?? 0);
    for (const znak of dodatki ? [0, 1, -1] : [0]) {
      for (let i = 0; i < x.length; i++) {
        let s = 0;
        for (let k = 0; k < c.length; k++) if (c[k] !== 0) s += c[k]! * (proste[k]![i]! + (znak ? znak * dodatki![k]![i]! : 0));
        if (s < min[i]!) min[i] = s;
        if (s > max[i]!) max[i] = s;
      }
    }
  }
  return { x, min, max, ile: kombinacje.length };
}

const PRZECHYLY: readonly ('norma' | 'zajecia' | null)[] = [null, 'norma', 'zajecia'];

describe('obwiednia i wszystkie kombinacje wypisane po kolei', () => {
  it.each(ramy)('losowa rama %i', (ziarno) => {
    const przechyl = PRZECHYLY[ziarno % PRZECHYLY.length] ?? null;
    const parametry = ziarno % 4 === 0 ? { ...PARAMETRY_PL, kombinacja: '6.10' as const } : PARAMETRY_PL;
    const u = losowaRama(ziarno, { kombinacja: parametry.kombinacja, ...(przechyl && { przechyl }) });
    const r = policzona(u);
    const nr = ziarno % r.rama.model.prety.length;
    for (const sila of SILY) {
      const pelna = wypisana(u, nr, sila, 8, przechyl, parametry);
      expect(pelna.ile).toBeGreaterThan(100);
      const skala = Math.max(...pelna.max.map(Math.abs), ...pelna.min.map(Math.abs), 1e-3);
      const [duzo, malo] = [skrajnaNaPrecie(r, 'sgn', sila, nr, 1), skrajnaNaPrecie(r, 'sgn', sila, nr, -1)];
      pelna.x.forEach((x, i) => {
        // Podwojona stacja na granicy patrzy raz z lewej, raz z prawej strony.
        const gdzie = miejscePreta(r, nr, x, pelna.x[i + 1] === x ? -1 : pelna.x[i - 1] === x ? 1 : i === 0 ? 1 : -1);
        for (const [znak, v] of [[1, pelna.max[i]!], [-1, pelna.min[i]!]] as const) {
          const wprost = skrajnaWMiejscu(r, 'sgn', sila, gdzie, znak);
          expect(Math.abs(wprost.wartosc - v), `${sila} w x = ${x}: ${wprost.wartosc}, wypisane ${v}`).toBeLessThan(1e-7 * skala);
          // Układ, który program podaje, naprawdę daje tę siłę.
          expect(Math.abs(silyOdpowiadajace(r, wprost.kombinacja, gdzie, [sila])[sila] - v)).toBeLessThan(1e-7 * skala);
        }
        expect(duzo.wartosc).toBeGreaterThanOrEqual(pelna.max[i]! - 1e-7 * skala);
        expect(malo.wartosc).toBeLessThanOrEqual(pelna.min[i]! + 1e-7 * skala);
      });
    }
  });
});

it('wykres obwiedni i pytanie o jedno miejsce dają tę samą liczbę', () => {
  for (const ziarno of ramy.slice(0, 8)) {
    const r = policzona(losowaRama(ziarno, { przechyl: 'norma' }));
    for (const stan of ['sgn', 'charakterystyczna', 'quasiStala'] as const) {
      for (const p of obwiedniaRamy(r, stan).prety) {
        for (const sila of SILY) {
          for (let i = 0; i < p.x.length; i += 7) {
            const gdzie = { nr: p.nr, x: p.x[i]!, przedzial: p.przedzial[i]! };
            expect(p.sily[sila]!.max[i]).toBeCloseTo(skrajnaWMiejscu(r, stan, sila, gdzie, 1).wartosc, 7);
            expect(p.sily[sila]!.min[i]).toBeCloseTo(skrajnaWMiejscu(r, stan, sila, gdzie, -1).wartosc, 7);
          }
        }
      }
    }
  }
});

it('skrajna siła na pręcie jest dokładna: gęstszy wykres nie znajdzie większej', () => {
  for (const ziarno of ramy) {
    const r = policzona(losowaRama(ziarno, { przechyl: 'zajecia' }));
    for (const { nr, L } of r.rama.model.prety) {
      for (const znak of [1, -1] as const) {
        const naj = skrajnaNaPrecie(r, 'sgn', 'M', nr, znak);
        const wykres = wykresPreta(r.rama, stanKombinacjiRamy(r, naj.kombinacja), nr, 50);
        const wUkladzie = znak * Math.max(...wykres.sily.M.map((v) => znak * v));
        expect(znak * (wUkladzie - naj.wartosc)).toBeLessThan(1e-6 * Math.abs(naj.wartosc) + 1e-6);
        for (let i = 0; i <= 97; i++) expect(znak * (skrajnaWMiejscu(r, 'sgn', 'M', miejscePreta(r, nr, (L * i) / 97), znak).wartosc - naj.wartosc)).toBeLessThan(1e-6 * Math.abs(naj.wartosc) + 1e-6);
      }
    }
  }
});

it('siły θ·N to to samo co węzły przesunięte o y/200', () => {
  for (const ziarno of ramy.slice(0, 12)) {
    const u = losowaRama(ziarno);
    const r = policzona(u, 'zajecia');
    // Obciążenia zostają pionowe i poziome, a słupy się pochylają. Pręty zmieniają przy tym długość o setne części milimetra.
    for (const [strona, znak] of [['prawo', 1], ['lewo', -1]] as const) {
      const krzywa = policzona({ ...u, wezly: u.wezly.map((w) => ({ ...w, x: w.x + (znak * w.y) / 200 })) }, null);
      for (const { nr, dane } of r.rama.model.prety) {
        // Góra przekroju zostaje górą, więc w słupie pochylonym w lewo zamienia się stronami i moment ma przeciwny znak.
        const os = strona === 'lewo' && dane.id.startsWith('Słup') ? -1 : 1;
        for (const kierunek of [1, -1] as const) {
          const [a, b] = [skrajnaNaPrecie(r, 'sgn', 'M', nr, kierunek, [strona]).wartosc, os * skrajnaNaPrecie(krzywa, 'sgn', 'M', nr, (os * kierunek) as 1 | -1).wartosc];
          const skala = Math.max(...([1, -1] as const).map((z) => Math.abs(skrajnaNaPrecie(r, 'sgn', 'M', nr, z).wartosc)));
          expect(Math.abs(a - b), `rama ${ziarno}, pręt ${nr}, ${strona}: ${a} i ${b}`).toBeLessThan(0.01 * skala);
        }
      }
    }
  }
});

// --- Te same siły w elementach ---

const { srodowisko: { wiekObciazenia: _, ...srodowisko }, zbrojenie } = nowyProjekt();
const wspolne = { stalPodluzna: 'B500SP', stalStrzemion: 'B500SP', srodowisko, parametry: { ...PARAMETRY_PL, gammaQ: 1.2 } } as const;
const prety = (liczba: number) => ({ liczba, srednica: 20 });
const zElementem = (u: Uklad, e: ElementBelka | ElementSlup): Uklad => zUklad.parse({ ...u, elementy: [e] });

describe('rygiel i słup biorą siły z tej samej obwiedni', () => {
  it.each(ramy.slice(0, 10))('losowa rama %i', (ziarno) => {
    const u = losowaRama(ziarno, { przechyl: 'norma' });
    const r = policzona(u);
    const naj = (id: string, sila: SilaPreta, znak: 1 | -1) => skrajnaNaPrecie(r, 'sgn', sila, r.rama.model.numerPreta.get(id)!, znak).wartosc;

    const rygiel = 'Rygiel A1';
    const { L } = r.rama.model.prety[r.rama.model.numerPreta.get(rygiel)!]!;
    const b = zElementem(u, { id: 'R', rodzaj: 'belka', prety: [rygiel], ...wspolne, zbrojenie: { ...zbrojenie, prety: zbrojenie.prety.map((p) => ({ ...p, odX: 0, doX: L })) } });
    const projekt = belkaZUkladu(b, 'R');
    // Współczynniki ramy mają jednego właściciela, więc γ_Q = 1,2 wpisane w elemencie nie wygrywa.
    expect(projekt.parametry.gammaQ).toBe(1.5);
    const model = zbudujModel(projekt);
    const o = obwiedniaSgn(model, silyBezOdmowy(b, 'R', model));
    const zgodne = (a: number, v: number, dokladnosc: number, co: string) => expect(Math.abs(a - v), `${co}: ${a} i ${v}`).toBeLessThan(dokladnosc * Math.max(Math.abs(v), 1));
    zgodne(o.Mmin[0]!, skrajnaWMiejscu(r, 'sgn', 'M', miejscePreta(r, r.rama.model.numerPreta.get(rygiel)!, 0), -1).wartosc, 1e-6, 'M nad lewym słupem');
    zgodne(Math.max(...o.Vmax), naj(rygiel, 'V', 1), 1e-6, 'V');
    zgodne(Math.min(...o.N!.min), naj(rygiel, 'N', -1), 1e-6, 'N');
    // Belka ma 160 stacji, więc szczyt paraboli mija o ułamek promila.
    zgodne(Math.max(...o.Mmax), naj(rygiel, 'M', 1), 1e-3, 'M w przęśle');

    // Rygiel otwarty z komórki zestawienia pokazuje w stanie obliczeniowym właśnie ten układ.
    const wybrana = skrajnaWMiejscu(r, 'sgn', 'M', miejscePreta(r, r.rama.model.numerPreta.get(rygiel)!, 0), -1);
    const zPodporami = { ...projekt, belka: { ...projekt.belka, podpory: przegubowe([0, L], { szerokosc: 400 }, (i) => (i ? 'B1' : 'A1')) } };
    const sily = silyBezOdmowy(b, 'R', zbudujModel(zPodporami));
    const w = analizuj(zPodporami, undefined, sily, mnoznikiElementu(r, wybrana.kombinacja));
    if (!w.ok) throw new Error(w.uwagi[0]!.tresc);
    zgodne(w.analiza.stany.sgn.sily.M[0]!, wybrana.wartosc, 1e-6, 'M w wybranym układzie');

    const slup = 'Słup A1';
    const s = policzSlupUkladu(zElementem(u, {
      id: 'S', rodzaj: 'slup', prety: [slup], ...wspolne,
      zbrojenie: { otulina: 30, strzemiona: { srednica: 8, rozstaw: 300, rozstawPrzyKoncach: 180, spinki: false }, prety: { uklad: 'boki', dol: prety(3), gora: prety(3), przod: prety(0), tyl: prety(0) } },
    }), 'S');
    if (!s.ok) throw new Error(s.uwagi[0]!.tresc);
    const momenty = s.dane.zestawy.flatMap(({ pion: p }) => [p.poczatek, p.koniec, ...(p.miedzy ? [p.miedzy.min, p.miedzy.max] : [])]);
    zgodne(Math.max(...s.dane.zestawy.map((z) => z.N)), -naj(slup, 'N', -1), 1e-6, 'N w słupie');
    zgodne(Math.max(...momenty), naj(slup, 'M', 1), 1e-6, 'M max w słupie');
    zgodne(Math.min(...momenty), naj(slup, 'M', -1), 1e-6, 'M min w słupie');
    expect(s.dane.parametry.gammaQ).toBe(1.5);
    // Rama jest już krzywa, więc słup nie dostaje imperfekcji drugi raz.
    expect(s.dane.opcje.imperfekcja).toBe('uklad');
  });
});
