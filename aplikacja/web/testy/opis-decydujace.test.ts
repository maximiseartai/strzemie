import { createElement, Fragment } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { assert, describe, expect, it } from 'vitest';
import { decydujacy, type Sprawdzenie } from '@strzemie/silnik';
import { krokiWarunkuSlupa, krokiWarunkuStopy } from '@strzemie/edycja/kroki-warunku';
import { slupStartowy } from '@strzemie/edycja/slup';
import { ID_ZACZATKOW, zbudujZaczatek } from '@strzemie/edycja/zaczatki';
import { stropHali } from '@strzemie/strop';
import { wykorzystanie } from '../src/format.ts';
import type { DokumentOpisu } from '../src/opis/Dokument.tsx';
import { dokumentStropu } from '../src/opis/index.tsx';
import { zMalej } from '../src/opis/kroki.tsx';
import { dokumentRamy } from '../src/opis/rama/index.tsx';
import { opisRamy, type PozycjaRamy } from '../src/opis/rama/tresc.ts';
import { opisStropu, type PozycjaOpisu } from '../src/opis/tresc.ts';
import { widoczny } from '../src/powloka/werdykt.ts';
import { policzona, startowaStopa } from '../src/stopa/model.ts';
import { odpowiedz } from '../src/stopa/slowa.ts';
import { cienkiStrop, OPISY, zRyglem } from './opisy.ts';

const [strop, cienki] = [opisStropu(stropHali()), opisStropu(cienkiStrop())];

const RAMY = [zRyglem(), slupStartowy(), ...ID_ZACZATKOW.map((id) => zbudujZaczatek(id))].map((u) => opisRamy(u));

interface Przypadek {
  readonly nazwa: string;
  readonly dokument: DokumentOpisu;
  readonly pozycja: PozycjaOpisu | PozycjaRamy;
}

const PRZYPADKI: readonly Przypadek[] = [
  ...[strop, cienki].flatMap((o) => o.pozycje.map((pozycja) => ({ nazwa: `${o === cienki ? 'za cienki strop' : 'strop'}, ${pozycja.nazwa}`, dokument: dokumentStropu(o), pozycja }))),
  ...RAMY.flatMap((o) => o.pozycje.map((pozycja) => ({ nazwa: `${o.nazwa}, ${pozycja.nazwa}`, dokument: dokumentRamy(o), pozycja }))),
];

function kartki({ dokument, pozycja }: Przypadek, pelne: boolean): string {
  const czesc = dokument.czesci.find((c) => c.id === pozycja.element.id);

  return (czesc?.sekcje({ pelne, zapisLiter: 'mi', wybrane: new Set([pozycja.element.id]) }) ?? []).map((s) => renderToStaticMarkup(createElement(Fragment, null, s.tresc))).join('');
}

const TABELA = /<table[^>]*>\s*<thead><tr><th scope="col">Warunek<.*?<\/table>/gsu;

const WIERSZ = /<th scope="row">(.*?) <i>(.*?)<\/i><\/th>.*?<b>(.*?)<\/b>/gsu;

const wTabelach = (html: string): string[] => [...html.matchAll(TABELA)].flatMap(([tabela]) => [...tabela.matchAll(WIERSZ)].map(([, nazwa, punkt, procent]) => `${nazwa} ${punkt} ${procent}`)).toSorted();

const jakoTekst = (tekst: string): string => renderToStaticMarkup(createElement(Fragment, null, tekst));

const wiersz = (s: Sprawdzenie): string => jakoTekst(`${s.nazwa} ${s.punkt} ${wykorzystanie(s.wytezenie)}`);

const krokow = (html: string): number => html.split('data-krok').length - 1;

describe.each(PRZYPADKI.map((p) => [p.nazwa, p] as const))('opis domyślny: %s', (_, p) => {
  const { sprawdzenia } = p.pozycja;
  const [domyslny, pelny] = [kartki(p, false), kartki(p, true)];

  it('każdy warunek, który dotyczy elementu, ma wiersz z procentem i punktem normy', () => {
    const wszystkie = sprawdzenia.filter(widoczny).map(wiersz).toSorted();

    expect(wTabelach(domyslny)).toEqual(wszystkie);
    expect(wTabelach(pelny)).toEqual(wszystkie);
  });

  it('kroki ma ten warunek, który zestawienie podaje jako decydujący', () => {
    const s = decydujacy(sprawdzenia);

    if (!s || s.wytezenie === 0 || s.grupa === 'konstrukcja') return;
    expect(domyslny).toContain(`<h3>Decyduje: ${jakoTekst(zMalej(s.nazwa))}</h3>`);
    expect(krokow(domyslny)).toBeGreaterThan(1);
    expect(krokow(domyslny)).toBeLessThan(krokow(pelny) / 2);
  });
});

it('prawie każdy przypadek ma warunek, który decyduje', () => {
  expect(PRZYPADKI.length).toBeGreaterThan(12);
  expect(PRZYPADKI.filter(({ pozycja }) => decydujacy(pozycja.sprawdzenia)).length).toBeGreaterThan(PRZYPADKI.length - 2);
});

describe('kroki jednego warunku', () => {
  const rachunki = [...strop.pozycje, ...cienki.pozycje, ...RAMY.flatMap((o) => o.pozycje)].flatMap(({ rachunek }) => (rachunek.wynik?.ok ? [rachunek] : []));

  it('w stopie dotyczą tylko jego kierunku', () => {
    const stopy = rachunki.flatMap((r) => (r.rodzaj === 'stopa' && r.wynik?.ok ? [r.wynik] : []));
    const zKierunkiem = stopy.flatMap(({ dane, wynik }) => wynik.sprawdzenia.flatMap(({ id, grupa }) => (grupa === 'nosnosc' && /-[BL]$/.test(id) ? [{ id, r: krokiWarunkuStopy(dane, wynik, id) }] : [])));

    expect(zKierunkiem.length).toBeGreaterThan(7);

    for (const { id, r } of zKierunkiem) {
      expect(r.dlaCzego, id).toMatch(new RegExp(`^Kierunek ${id.slice(-1)},`));
      expect(r.kroki.length, id).toBeGreaterThan(3);
    }
  });

  it.each([
    ['dociskSlupa', 'Docisk', /^\\sigma_\{Rd,u\}$/u],
    ['stykSlupa', 'Styk słupa ze stopą', /^[MN]_\{Rd\}$/u],
    ['zakotwienieSlupa', 'Pręty startowe', /^l_\{bd\}$/u],
    ['zakladSlupa', 'Pręty startowe', /^l_0$/u],
    ['rozszczepienieStopy', 'Docisk', /^(A_\{s,T\}|\\frac\{\\sigma_c\}\{f_\{cd\}\})$/u],
  ])('w połączeniu stopy ze słupem %s ma tylko swoją część', (id, czesc, wlasnyKrok) => {
    const stopy = rachunki.flatMap((r) => (r.rodzaj === 'stopa' && r.wynik?.ok ? [r.wynik] : []));
    const policzone = stopy.flatMap(({ dane, wynik }) => (wynik.sprawdzenia.some((s) => s.id === id && s.status !== 'nieDotyczy') ? [krokiWarunkuStopy(dane, wynik, id)] : []));

    expect(policzone.length).toBeGreaterThan(2);

    for (const { kroki, dlaCzego } of policzone) {
      expect(dlaCzego).toMatch(new RegExp(`^${czesc}`, 'u'));
      expect(kroki.some(({ symbol }) => wlasnyKrok.test(symbol))).toBe(true);
      expect(kroki.length).toBeLessThan(15);
    }
  });

  it('zdanie o stopie podaje ten sam warunek, który zestawienie w opisie nazywa decydującym', () => {
    const stopy = rachunki.flatMap((r) => (r.rodzaj === 'stopa' && r.wynik?.ok ? [r.wynik] : []));

    const startowa = policzona(startowaStopa());

    assert(startowa.ok);

    const spelnione = [...stopy, startowa].filter((s) => odpowiedz(s).zle === null);

    expect(spelnione.length).toBeGreaterThan(2);

    for (const s of spelnione) expect(odpowiedz(s).pod).toContain(wykorzystanie(decydujacy(s.wynik.sprawdzenia)?.wytezenie ?? Number.NaN));
  });

  it('w słupie kończą się nośnością, także przy samej sile', () => {
    const slupy = rachunki.flatMap((r) => (r.rodzaj === 'slup' && r.wynik?.ok ? [r.wynik] : []));

    expect(slupy.length).toBeGreaterThan(2);

    for (const s of slupy) {
      const sila = s.wynik.sprawdzenia.find((q) => q.id === 'silaSlupa');
      const ostatni = krokiWarunkuSlupa(s, 'silaSlupa')?.kroki.at(-1);
      assert(sila && ostatni);

      expect(ostatni.symbol).toBe('N_{Rd}');
      expect(ostatni.wynik).toBeCloseTo(sila.granica, 6);
    }
  });
});

it('ściana i płyta mają w opisie domyślnym rachunek najmocniejszego miejsca', () => {
  for (const [nazwa, dokument] of OPISY.slice(-2)) {
    const kroki = (pelne: boolean): number => krokow(dokument.czesci.flatMap((c) => c.sekcje({ pelne, zapisLiter: 'mi', wybrane: new Set([c.id]) }).map((s) => renderToStaticMarkup(createElement(Fragment, null, s.tresc)))).join(''));

    expect(kroki(false), nazwa).toBeGreaterThan(2);
    expect(kroki(false), nazwa).toBeLessThanOrEqual(kroki(true));
  }
});
