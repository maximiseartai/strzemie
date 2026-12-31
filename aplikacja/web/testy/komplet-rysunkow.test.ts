import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { zbudujZaczatek } from '@strzemie/edycja/zaczatki';
import { stropHali, type Teczka } from '@strzemie/strop';
import type { Uklad } from '@strzemie/uklady';
import type { Format } from '../src/prety/arkusz.ts';
import { Kartki } from '../src/prety/OknoKartek.tsx';
import { kompletRamy, kompletStropu, spisElementu, type Komplet } from '../src/rysunek/komplet.ts';
import { dxfElementu, kartkiKompletu } from '../src/rysunek/kartki-kompletu.ts';
import { zeStopaRamy } from '../src/stopa/model.ts';
import { rygielNadSlupem, slupyPodBelka } from '../src/teczka/sasiedzi.ts';

const OPCJE = { slupyIdaWyzej: false };

const STROP = kompletStropu(stropHali(), OPCJE);

const bezPretowSlupa = (t: Teczka): Teczka => ({ ...t, elementy: t.elementy.map((e) => { if (e.rodzaj !== 'slup') return e; const { zbrojenie: _, ...slup } = e.slup;

 return { ...e, slup }; }) });

const strony = (komplet: Komplet, format: Format): string[] => renderToStaticMarkup(createElement(Kartki, { kartki: kartkiKompletu(komplet, format), format })).split('<article').slice(1);

const napis = (html: string): string => html.replaceAll(/<[^>]+>/g, ' ').replaceAll(/\s+/g, ' ');

describe('komplet rysunków stropu', () => {
  it('ma każdy element z liczbą sztuk, w kolejności pozycji', () => {
    expect(STROP.elementy.map((e) => [e.nr, e.nazwa, e.sztuk])).toEqual([[1, 'Płyta stropu', 1], [2, 'Żebro', 5], [3, 'Podciąg', 2], [4, 'Słup', 2], [5, 'Stopa', 2]]);
    expect(STROP.bezRysunku).toEqual([]);
  });

  it.each(['A4', 'A3', 'A2'] as const)('%s: każda kartka ma tabliczkę i swój numer, a spis mówi, na której kartce jest element', (format) => {
    const kartki = strony(STROP, format).map(napis);
    const [spis] = kartki;

    for (const [i, k] of kartki.entries()) {
      expect(k).toContain('Rysunek');
      expect(k).toContain(`${i + 1} z ${kartki.length}`);
    }

    for (const e of STROP.elementy) {
      const swoje = kartki.flatMap((k, i) => (i > 0 && k.includes(`${e.nazwa}${e.sztuk > 1 ? `, ${e.sztuk} szt.` : ''} , zbrojenie`) ? [i + 1] : []));
      const zakres = swoje.length > 1 ? `${swoje[0]}–${swoje.at(-1)}` : String(swoje[0]);
      expect(swoje.length, e.nazwa).toBeGreaterThan(0);
      expect(spis).toContain(` ${e.nr} ${e.nazwa} ${zakres} ${e.sztuk} `);
    }
  });

  it('masa ze spisu to suma mas z wykazów razy sztuki', () => {
    const razem = STROP.elementy.reduce((s, e) => s + e.sztuk * spisElementu(e).masa, 0);
    const [, sumy = ''] = /Masa stali(.*?)<\/tr>/su.exec(strony(STROP, 'A3').join('')) ?? [];
    const zeSpisu = [...sumy.matchAll(/<td>([\d\s]+,\d)<\/td>/g)].map(([, v = '']) => Number(v.replaceAll(/\s/g, '').replace(',', '.')));
    const calosc = zeSpisu.at(-1) ?? 0;
    expect(Math.abs(calosc / razem - 1)).toBeLessThan(0.002);
    expect(zeSpisu.slice(0, -1).reduce((s, v) => s + v, 0)).toBeCloseTo(calosc, 6);
  });

  it('przekrój nie maleje tylko dlatego, że jego podpis jest długi', () => {
    for (const format of ['A4', 'A3'] as const) {
      const skale = kartkiKompletu(STROP, format).flatMap((k) => [...k.skale.matchAll(/przekroje 1:(\d+)/g)].map(([, s]) => Number(s)));
      expect(skale.length).toBeGreaterThan(3);
      expect(Math.max(...skale)).toBeLessThanOrEqual(25);
    }
  });

  it('element bez prętów nie ma kartki, a spis mówi dlaczego', () => {
    const k = kompletStropu(bezPretowSlupa(stropHali()), OPCJE);
    expect(k.elementy.map((e) => e.nazwa)).not.toContain('Słup');
    expect(napis(strony(k, 'A3')[0] ?? '')).toContain('Słup, bez rysunku: Nikt nie dobrał jeszcze prętów.');
  });

  it('nad słupem jest podciąg z obu stron, a pod podciągiem słup', () => {
    const podciag = stropHali().elementy.find((e) => e.id === 'podciag');
    expect(rygielNadSlupem(stropHali(), 'slup', 0)).toEqual({ h: podciag?.rodzaj === 'belka' ? podciag.projekt.przekroj.h : 0, lewy: true, prawy: true });
    expect([...slupyPodBelka(stropHali(), 'podciag', 0).values()]).toEqual([{ dol: true, gora: false }]);
    expect(slupyPodBelka(stropHali(), 'zebro', 0).size).toBe(0);
  });

  it('każdy element ma swój DXF', () => { for (const e of STROP.elementy) expect(dxfElementu(e), e.nazwa).toMatch(/^\s*0\r?\nSECTION[\s\S]*EOF\s*$/); });
});

describe('komplet rysunków ramy', () => {
  const RAMA: Uklad = zeStopaRamy(zbudujZaczatek('projekt'), 'B');

  it('ma elementy z prętami, a o reszcie mówi, że nie ma ich w komplecie', () => {
    const k = kompletRamy(RAMA);
    expect(k.elementy.map((e) => e.nazwa)).toEqual(['Stopa pod słupem B']);
    expect(k.bezRysunku.map((b) => b.nazwa)).toEqual([expect.stringMatching(/^Rygle DE/), expect.stringMatching(/^Słupy AD/), expect.stringMatching(/^Stopy pod słupami/)]);
  });
});
