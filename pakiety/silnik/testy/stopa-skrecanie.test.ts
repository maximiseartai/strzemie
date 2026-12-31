import { describe, expect, it } from 'vitest';

import { krokiStopy, policzStope, sredniPromien, type SilyStopy } from '../src/index.ts';
import type { WKierunkach } from '../src/stopa/dane.ts';
import { policzTex } from './policz-tex.ts';
import { obliczeniowe, stopa } from './stopa-pomoc.ts';

const PODZIAL = 200;

const POLE: WKierunkach<number> = { L: 2.4, B: 1.6 };

interface Punkt {
  x: number;
  y: number;
}

const siatka = ({ L, B }: WKierunkach<number>): Punkt[] => Array.from({ length: PODZIAL ** 2 }, (_, i) => ({ x: L * (((i % PODZIAL) + 0.5) / PODZIAL - 0.5), y: B * ((Math.floor(i / PODZIAL) + 0.5) / PODZIAL - 0.5) }));

const srednia = (punkty: readonly Punkt[], f: (p: Punkt) => number): number => punkty.reduce((suma, p) => suma + f(p), 0) / punkty.length;

const SILY = { V: 700, H: { L: 60, B: 25 }, M: { L: 40, B: 30 }, T: 35 } as const satisfies SilyStopy;

const dane = (sily: SilyStopy) => stopa({ L: 2.4, B: 2, h: 0.6, slup: { ksztalt: 'prostokat', L: 400, B: 300 }, glebokosc: 1.2, zasypka: 18, grunt: { rodzaj: 'parametry', ciezar: 19, fi: 28, c: 0 }, zestawy: [obliczeniowe(sily)] });

const przesuwPrzy = (sily: SilyStopy) => policzStope(dane(sily));

const przesuw = (sily: SilyStopy) => przesuwPrzy(sily).sprawdzenia.find((s) => s.id === 'przesuwStopy');

const wytezenia = (sily: SilyStopy): string => przesuwPrzy(sily).sprawdzenia.map((s) => `${s.id} ${s.wytezenie}`).join();

describe('skręcanie stopy, 6.5.3', () => {
  it('średnia odległość od środka zgadza się z całką po polu, a dla kwadratu z tablicą', () => {
    expect(sredniPromien(POLE)).toBeCloseTo(srednia(siatka(POLE), ({ x, y }) => Math.hypot(x, y)), 4);
    expect(sredniPromien({ L: 2, B: 2 })).toBeCloseTo(0.7652, 4);
  });

  it('dodawanie T/r do siły jest po bezpiecznej stronie: tarcie obrócone wokół dowolnego punktu przenosi więcej', () => {
    const punkty = siatka(POLE);
    const promien = sredniPromien(POLE);

    for (const odSrodka of [0, 0.1, 0.3, 0.6, 1, 2, 5, 50]) {
      const doBieguna = ({ x, y }: Punkt): number => Math.hypot(x, y + odSrodka);
      const H = srednia(punkty, (p) => (p.y + odSrodka) / doBieguna(p));
      const T = srednia(punkty, (p) => (p.x ** 2 + p.y * (p.y + odSrodka)) / doBieguna(p));

      expect(H + T / promien, `biegun ${odSrodka} m od środka`).toBeGreaterThan(0.999);
    }
  });

  it('do siły poziomej dochodzi T przez średni promień docisku', () => {
    const promienie = przesuwPrzy(SILY).kombinacje.map((k) => k.obliczeniowe.skrecanie?.promien ?? 0);
    const Hd = przesuw(SILY)?.wartosc;

    expect(przesuw({ ...SILY, T: 0 })?.wartosc).toBeCloseTo(Math.hypot(SILY.H.L, SILY.H.B), 9);
    expect(promienie.map((r) => Math.hypot(SILY.H.L, SILY.H.B) + SILY.T / r).some((H) => Math.abs(H - (Hd ?? 0)) < 1e-9)).toBe(true);
  });

  it('sam moment skręcający też jest sprawdzony, a za duży nie przechodzi', () => {
    const samo = { ...SILY, H: { L: 0, B: 0 } };

    expect(przesuw({ ...samo, T: 20 })?.wytezenie).toBeGreaterThan(0);
    expect(przesuw({ ...samo, T: 5000 })).toMatchObject({ status: 'przekroczone' });
  });

  it('każda siła osobno zmienia jakiś warunek', () => {
    const bez = { V: { V: 400 }, HL: { H: { L: 0, B: 25 } }, HB: { H: { L: 60, B: 0 } }, ML: { M: { L: 0, B: 30 } }, MB: { M: { L: 40, B: 0 } }, T: { T: 0 } };

    for (const [sila, brak] of Object.entries(bez)) expect(wytezenia({ ...SILY, ...brak }), sila).not.toBe(wytezenia(SILY));
  });

  it('podstawienie kroku z siłą zastępczą daje jego wynik', () => {
    const d = dane(SILY);
    const krok = krokiStopy(d, policzStope(d)).flatMap((r) => r.czesci.flatMap((c) => c.kroki)).find((k) => k.symbol === 'H_d');

    expect(krok && policzTex(krok.podstawienie) / krok.wynik).toBeCloseTo(1, 2);
  });
});
