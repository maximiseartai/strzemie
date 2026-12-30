/** Belka, która jest prętem ramy, dostaje siły z zewnątrz. Bez nich nic się nie zmienia, a z nimi wszystkie ekrany widzą te same. */
import { describe, expect, it } from 'vitest';
import {
  analizuj, PRZYKLADY, przypadkiPodstawowe, sladObliczen, ugiecieWCzasie, zapasBelki, zbudujModel, zlozStan, zProjekt, type Projekt, type Przypadek, type WynikAnalizy,
} from '../src/index.ts';
import { belkaNaPodporach, liniowe } from './pomoc.ts';

type Policzona = Extract<WynikAnalizy, { ok: true }>;
const policz = (p: Projekt, sily?: readonly Przypadek[]): Policzona => {
  const w = analizuj(p, undefined, sily);
  if (!w.ok) throw new Error(w.uwagi.map((u) => u.tresc).join(' '));
  return w;
};
const wlasne = (p: Projekt): Przypadek[] => {
  const w = przypadkiPodstawowe(zbudujModel(p));
  if (!w.ok) throw new Error(w.blad.opis);
  return w.wartosc;
};
const przyklady = PRZYKLADY.map((p) => ({ nazwa: p.projekt.nazwa, projekt: zProjekt.parse(p.projekt) })).filter(({ projekt }) => analizuj(projekt).ok);

describe.each(przyklady)('$nazwa', ({ projekt }) => {
  it('własne siły podane z zewnątrz dają co do bitu ten sam wynik, ślad i zapas', () => {
    const [bez, z] = [policz(projekt), policz(projekt, wlasne(projekt))];
    expect('zUkladu' in bez).toBe(false);
    // Obciążenie stałe dzieli na przęsła tylko belka, która sama liczy siły.
    const { rownowaga: _, ...obwiednie } = bez.analiza.obwiednieReakcji;
    expect(z.analiza.obwiednieReakcji).toMatchObject(obwiednie);
    expect({ ...z.analiza, obwiednieReakcji: null, uwagi: null, sprawdzenia: null }).toEqual({ ...bez.analiza, obwiednieReakcji: null, uwagi: null, sprawdzenia: null });
    expect(z.analiza.sprawdzenia).toEqual(bez.analiza.sprawdzenia);
    for (const { id } of bez.analiza.sprawdzenia) expect(sladObliczen(z, id), id).toEqual(sladObliczen(bez, id));
    expect(zapasBelki(z).mnoznik).toBeCloseTo(zapasBelki(bez).mnoznik, 6);
  });
});

it('siły z ramy trafiają do sprawdzeń, śladu, zapasu i ugięcia, choć projekt mówi co innego', () => {
  const p = belkaNaPodporach([0, 6], 6, [liniowe('q', 'A', 20, 0, 6)]);
  const polowa = wlasne(p).map((q): Przypadek => ({ ...q, ...zlozStan([q], [0.5]) }));
  const [cala, zRamy] = [policz(p), policz(p, polowa)];
  const wytezenie = (w: Policzona) => w.analiza.sprawdzenia.find((s) => s.id === 'zginanie')!.wytezenie;
  expect(wytezenie(zRamy)).toBeCloseTo(wytezenie(cala) / 2, 9);
  expect(zRamy.analiza.stany.teraz.sily.M[80]).toBeCloseTo(cala.analiza.stany.teraz.sily.M[80]! / 2, 9);
  const moment = (w: Policzona) => sladObliczen(w, 'zginanie').find((k) => k.symbol.startsWith('M_{Ed'))!.wynik;
  expect(moment(zRamy)).toBeCloseTo(moment(cala) / 2, 6);
  expect(zapasBelki(zRamy).mnoznik).toBeCloseTo(2 * zapasBelki(cala).mnoznik, 1);
  expect(ugiecieWCzasie(zRamy)!.czesci[0]!.koncowe).toBeLessThan(0.6 * ugiecieWCzasie(cala)!.czesci[0]!.koncowe);
});
