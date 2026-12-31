import { createElement, Fragment } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { nazwaPliku } from '@strzemie/edycja/slowa';
import { zbudujZaczatek } from '@strzemie/edycja/zaczatki';
import { stropHali } from '@strzemie/strop';
import type { Wezel } from '@strzemie/wymiana';
import { pelnaNazwa, znajdzRysunki, type Znaleziony } from '../src/druk/rysunki.ts';
import type { Sekcja } from '../src/notka/Strony.tsx';
import { sekcjePozycji } from '../src/opis/pozycja.tsx';
import { kartkaRamy } from '../src/opis/rama/pozycje.tsx';
import { sekcjeRamy } from '../src/opis/rama/Rama.tsx';
import { opisRamy } from '../src/opis/rama/tresc.ts';
import { kartkaStropu } from '../src/opis/strop.tsx';
import { opisStropu } from '../src/opis/tresc.ts';
import { WykresyNaPapierze } from '../src/uklad/WykresyNaPapierze.tsx';
import { widziany, wynikRamy, jestObliczona } from '../src/uklad/wynik.ts';
import { zeStopaRamy } from '../src/stopa/model.ts';
import { drzewoHtml } from './html-do-drzewa.ts';

const jestSvg = (w: Wezel): w is Wezel => w.nodeName === 'svg';

const nazwy = (html: string): string[] => znajdzRysunki(drzewoHtml(html), 'Dom', jestSvg).map(pelnaNazwa);

describe('nazwa pliku z rysunkiem', () => {
  it.each([
    ['pozycja z nagłówka i wielkość', '<h1>Poz. 2. Rygiel DE</h1><svg aria-label="Moment zginający"></svg>', ['Rygiel DE, moment zginający']],
    ['bez jednostki i bez drugiego zdania', '<svg aria-label="Moment zginający, kNm, STA1. Ciężar własny"></svg>', ['Dom, moment zginający, STA1']],
    ['nazwa pozycji nie powtarza się', '<h1>Poz. 1. Żebro</h1><svg aria-label="Schemat belki: Żebro"></svg>', ['Żebro, schemat belki']],
    ['krótka nazwa zamiast długiego opisu dla czytnika', '<svg data-tytul="Obwiednia: siła poprzeczna" aria-label="Siła poprzeczna, największa 12 kN w pręcie A"></svg>', ['Dom, obwiednia, siła poprzeczna']],
    ['dwa takie same rysunki', '<svg aria-label="Przekrój"></svg><svg aria-label="Przekrój"></svg>', ['Dom, przekrój', 'Dom, przekrój 2']],
    ['znak bez nazwy i oś nie są rysunkami', '<svg width="18"></svg><svg data-os="" aria-label="Oś"></svg>', []],
  ])('%s', (_, html, oczekiwane) => { expect(nazwy(html)).toEqual(oczekiwane); });
});

const drzewo = (sekcje: readonly Sekcja[]): Wezel => drzewoHtml(sekcje.map((s) => `<section>${renderToStaticMarkup(createElement(Fragment, null, s.tresc))}</section>`).join(''));

const zOpisuStropu = (): Znaleziony<Wezel>[] => {
  const o = opisStropu(stropHali());

  return znajdzRysunki(drzewo(o.pozycje.flatMap((p) => sekcjePozycji({ p: kartkaStropu(o, p), pelne: false, zapisLiter: 'mi', szerokosc: 700 }))), 'Strop hali', jestSvg);
};

const zOpisuRamy = (): Znaleziony<Wezel>[] => {
  const o = opisRamy(zeStopaRamy(zbudujZaczatek('projekt'), 'B'));

  return znajdzRysunki(drzewo([...sekcjeRamy(o, { pelne: true, zapisLiter: 'mi' }, 700), ...o.pozycje.flatMap((p) => sekcjePozycji({ p: kartkaRamy(o, p, true), pelne: false, zapisLiter: 'mi', szerokosc: 700 }))]), 'Rama', jestSvg);
};

describe('rysunki z całego opisu', () => {
  it('strop: każda belka ma schemat, wykresy i przekroje, a wykres wzdłuż belki bierze oś', () => {
    const rysunki = zOpisuStropu();
    expect(rysunki.map(pelnaNazwa)).toEqual(expect.arrayContaining(['Żebro, schemat belki', 'Żebro, moment zginający', 'Żebro, siła poprzeczna', 'Podciąg, ugięcie', 'Słup, krzywa nośności', 'Stopa, przekrój stopy']));
    expect(rysunki.filter((r) => r.nazwa === 'Moment zginający' && r.os === null)).toEqual([]);
    expect(rysunki.filter((r) => r.nazwa === 'Schemat belki' && r.os !== null)).toEqual([]);
  });

  it.each([['strop', zOpisuStropu], ['rama', zOpisuRamy]] as const)('%s: nazwy plików są różne, krótkie i przejdą w Windows', (_, zbierz) => {
    const pliki = zbierz().map((r) => nazwaPliku(pelnaNazwa(r), 'png'));
    expect(pliki.length).toBeGreaterThan(15);
    expect(new Set(pliki.map((p) => p.toLowerCase())).size).toBe(pliki.length);

    for (const p of pliki) {
      expect(p.length, p).toBeLessThan(80);
      expect(p).not.toMatch(/kNm|\.\s|\s{2}|[\\/:*?"<>|]/);
    }
  });
});

describe('wykres ramy z ekranu', () => {
  const u = zbudujZaczatek('projekt');
  const [schemat] = u.przypadki;

  const zapisane = (co: 'razem' | { schemat: string }): (readonly [string, string | null])[] => {
    const w = widziany(u, wynikRamy(u), co, null);

    if (!jestObliczona(w)) throw new Error('Rama się nie policzyła.');

    return znajdzRysunki(drzewoHtml(renderToStaticMarkup(createElement(WykresyNaPapierze, { u, w, co }))), 'Rama', jestSvg).map((r) => [pelnaNazwa(r), r.naglowek] as const);
  };

  it('ma w nazwie schemat, który widać, a jednostkę w tytule', () => {
    expect(zapisane({ schemat: schemat!.id })).toEqual([
      [`Rama, moment zginający, ${schemat!.nazwa}`, `Moment zginający, kNm, ${schemat!.nazwa}`], [`Rama, siła poprzeczna, ${schemat!.nazwa}`, `Siła poprzeczna, kN, ${schemat!.nazwa}`], [`Rama, siła podłużna, ${schemat!.nazwa}`, `Siła podłużna, kN, ${schemat!.nazwa}`],
    ]);
  });

  it('wszystko naraz zostaje bez dopisku', () => { expect(zapisane('razem')[0]).toEqual(['Rama, moment zginający', 'Moment zginający, kNm']); });
});
