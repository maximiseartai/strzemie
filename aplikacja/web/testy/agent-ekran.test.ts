import { belkaStalowaNaStart, najlzejszyProfil, ustawRozpietoscBelki, wynikBelkiStalowej } from '@strzemie/edycja/belka-stalowa';
import { maNaprezenia, naprezeniePreta } from '@strzemie/edycja/naprezenia-preta';
import { zObwiednia } from '@strzemie/edycja/schematy';
import { jestKratownica } from '@strzemie/edycja/uklad';
import { policzWyboczenie } from '@strzemie/edycja/wyboczenie';
import { zbudujZaczatek, type IdZaczatku } from '@strzemie/edycja/zaczatki';
import { oknoWPamieci } from '@strzemie/narzedzia';
import { policzStopeUkladu, type Uklad } from '@strzemie/uklady';
import { describe, expect, it } from 'vitest';
import { rozmowa } from '../../../pakiety/narzedzia/testy/pomoc.ts';
import { otworzUklad, useUklad, zmienUklad } from '../src/stan/uklad.ts';
import { startowaStopa } from '../src/stopa/model.ts';
import { odpowiedz } from '../src/stopa/slowa.ts';
import { obwiednie } from '../src/uklad/obwiednia.ts';
import { coWidac } from '../src/uklad/stan.ts';
import { tabeleKonstrukcji } from '../src/uklad/tabele.ts';
import { jestObliczona, widziany, wynikRamy, type Obliczona } from '../src/uklad/wynik.ts';

const CYFRY = 4;

const SZUM = 1e-6;

const DO_POKAZANIA_KNM = 0.05;

const RAMY = ['rama', 'pietra', 'projekt', 'rama3d', 'kratownica', 'luk', 'ruszt'] as const satisfies readonly IdZaczatku[];

interface ZNaglowka {
  readonly ile: number;
  readonly pret: string;
}

function naEkranie(u: Uklad): Obliczona {
  const co = coWidac(u, null);
  const w = widziany(u, wynikRamy(u), co, co === 'obwiednia' ? obwiednie(u, 'sgn') : null);

  if (!jestObliczona(w)) throw new Error(`Rama się nie liczy: ${w.stan}`);

  return w;
}

function zNaglowka(u: Uklad): ZNaglowka {
  const w = naEkranie(u);
  const { M, N } = w.naj;
  const glowna = !jestKratownica(u) && M.wartosc > DO_POKAZANIA_KNM ? M : N;

  return { ile: Math.abs(glowna.wartosc), pret: glowna.pret };
}

const stan = (u: Uklad) => rozmowa(undefined, oknoWPamieci(u, 'okno', false)).wolaj('stan');

describe.each(RAMY)('%s', (id) => {
  const zwykla = zbudujZaczatek(id);

  it.each([['taka, jaka powstaje', zwykla], ['z obwiednią', zObwiednia(zwykla)], ['z trzy razy większym obciążeniem', { ...zObwiednia(zwykla), obciazenia: zwykla.obciazenia.map((o) => ('q1' in o ? { ...o, q1: 3 * o.q1, q2: 3 * o.q2 } : o)) }]] as const)('%s: największa siła z nagłówka stoi w stanie na pierwszym miejscu', async (_, u) => {
    const { ile, pret } = zNaglowka(u);
    const [pierwsza] = (await stan(u)).liczby;
    expect(Math.abs(pierwsza!.wartosc)).toBe(Number(ile.toPrecision(CYFRY)));
    expect(pierwsza!.co).toContain(` w ${pret},`);
  });
  it.each([['bez obwiedni', zwykla], ['z obwiednią', zObwiednia(zwykla)]] as const)('%s: mnożnik krytyczny i naprężenia są u agenta takie jak na ekranie', async (_, u) => {
    const k = rozmowa(undefined, oknoWPamieci(u, 'okno', false));
    const w = naEkranie(u);
    const { wynik } = policzWyboczenie(u, w);
    const { liczby } = await k.wolaj('policz', { pytanie: { o: 'statecznosc' } });
    expect(liczby!.slice(0, 1).map((l) => l.wartosc)).toEqual(wynik.ok ? [Number(wynik.wynik.mnoznik.toPrecision(CYFRY))] : []);

    for (const p of u.prety.filter((q) => maNaprezenia(u, q))) {
      const n = naprezeniePreta({ u, w, co: coWidac(u, null) }, p.id, null)!;
      const [sigma] = (await k.wolaj('policz', { pytanie: { o: 'naprezenia', pret: p.id } })).liczby!;
      expect(sigma).toMatchObject({ wartosc: Math.abs(n.mpa) < SZUM ? 0 : Number(n.mpa.toPrecision(CYFRY)), jednostka: 'MPa', zrodlo: n.skad });
    }
  });
  it.each([['bez obwiedni', zwykla], ['z obwiednią', zObwiednia(zwykla)]] as const)('%s: agent dostaje te same tabele, które pokazuje ekran', async (_, u) => {
    const k = rozmowa(undefined, oknoWPamieci(u, 'okno', false));

    for (const t of tabeleKonstrukcji(u, naEkranie(u))) {
      const { tabela } = await k.wolaj('policz', { pytanie: { o: 'tabela', jaka: t.id } });
      expect(tabela!.kolumny).toEqual(t.kolumny.map((q) => `${q.naglowek} [${q.jednostka}]`));
      expect(tabela!.wiersze.map((w) => [w.id, ...w.wartosci.map((v) => v.toPrecision(CYFRY))])).toEqual(t.wiersze.slice(0, tabela!.wiersze.length).map((w) => [w.rzecz.id, ...w.wartosci.map((v) => (Math.abs(v) < SZUM ? 0 : v).toPrecision(CYFRY))]));
    }
  });
});

it('zdanie o tym, czego program nie sprawdza przy stopie, jest też w werdykcie agenta', async () => {
  const u = startowaStopa();
  const { pod, zle } = odpowiedz(policzStopeUkladu(u, u.elementy![0]!.id));
  expect(zle).toBeNull();
  const { werdykt } = await stan(u);
  expect(werdykt.nieObejmuje.some((zdanie) => pod.endsWith(zdanie)), pod).toBe(true);
});

it.each([6, 9, 14])('belka stalowa %i m: agent proponuje ten sam profil, co przycisk na ekranie, i podaje te same warunki', async (rozpietosc) => {
  const u = ustawRozpietoscBelki(belkaStalowaNaStart(), rozpietosc);
  const b = wynikBelkiStalowej(u);
  expect(b.ok).toBe(true);

  if (!b.ok) return;
  const k = rozmowa(undefined, oknoWPamieci(u, 'okno', false));
  const { propozycje } = await k.wolaj('dobierz', { czego: 'wymiary' });
  expect(propozycje.map((p) => p.opis)).toEqual([najlzejszyProfil(b).wybrany!.przekroj.nazwa]);
  const { warunki } = await k.wolaj('policz', { pytanie: { o: 'warunki' } });
  expect(Object.fromEntries(warunki!.map((w) => [w.zrodlo, w.status]))).toEqual(Object.fromEntries(b.sprawdzenia.map((s) => [s.id, s.status])));
});

it('po zmianie agenta okno nie przelicza już stropu na ryglu po swojemu, więc siły są takie, o jakich agent powiedział', async () => {
  const k = rozmowa(undefined, oknoWPamieci(zbudujZaczatek('rama'), 'okno', false));
  await k.zmien({ co: 'dodaj', rodzaj: 'strop', dane: { rygle: ['CD'], redukcja: true } });
  const przed = k.okno.tresc() as Uklad;
  await k.zmien({ co: 'ustaw', gdzie: 'prety.CD.dlugosc', wartosc: 14 });
  const odAgenta = k.okno.tresc() as Uklad;
  expect(odAgenta.obciazenia.filter((o) => o.rodzaj === 'liniowe' && o.zeStropu)).not.toEqual(przed.obciazenia.filter((o) => o.rodzaj === 'liniowe' && o.zeStropu));
  otworzUklad(przed, null);
  zmienUklad(() => odAgenta);
  expect(useUklad.getState().uklad).toEqual(odAgenta);
});
