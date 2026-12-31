import { describe, expect, it } from 'vitest';

import { krokiStopy, policzStope, type RodzajGruntu, type WarstwaGruntu } from '../src/stopa/index.ts';
import { policzOsiadanie } from '../src/stopa/osiadanie.ts';

import { sily, stopa, zestaw } from './stopa-pomoc.ts';

const [CIEZAR, NACISK, BOK, SPOD, M0] = [12, 60, 2, 1, 1];

const DEKAD = Math.log10(50 / 0.25);

const przebieg = (rodzaj: RodzajGruntu, nacisk = NACISK) => {
  const wynik = policzOsiadanie({ podstawa: { L: BOK, B: BOK, D: SPOD }, nacisk, pierwotne: (z) => CIEZAR * z, warstwy: [{ strop: 0, nazwa: 'Warstwa', M0, M: 2, rodzaj }], odprezenie: 'sztywne' });

  if ('bezModulu' in wynik) throw new Error(wynik.bezModulu);

  return wynik;
};

const profil = (rodzaj: 'torf' | 'glina') => {
  const warstwy: WarstwaGruntu[] = [{ rodzaj: 'piasekSredni', strop: 0, ciezar: 18, fi: 33, c: 0, M0: 90 }, { rodzaj, strop: 1.4, ciezar: 13, fi: 10, c: 8, M0: 1, M: 2 }, { rodzaj: 'piasekSredni', strop: 2.4, ciezar: 18, fi: 33, c: 0, M0: 90 }];

  return stopa({ L: 2, B: 2, h: 0.5, glebokosc: 1.2, slup: { ksztalt: 'prostokat', L: 300, B: 300 }, zestawy: [zestaw(sily(300))], grunt: { rodzaj: 'profil', warstwy } });
};

describe('pełzanie torfu i namułu, PN-EN 1997-1, 6.6.2(4)', () => {
  it.each([['torf', 0.07], ['namul', 0.06]] as const)('%s: C_α to %s · C_c, a C_c wynika z modułu, bo ln 10 · σ′ / M₀ to nachylenie prostej w skali logarytmicznej', (rodzaj, stosunek) => {
    const { warstewki, pelzanie } = przebieg(rodzaj);

    const reczne = warstewki.map(({ od, dokad, dodatkowe }) => {
      const naprezenie = CIEZAR * ((od + dokad) / 2) + dodatkowe;

      const [mniej, wiecej] = [naprezenie * 0.999, naprezenie * 1.001];

      const nachylenie = (wiecej - mniej) / M0 / Math.log10(wiecej / mniej);

      return (dokad - od) * stosunek * nachylenie * DEKAD;
    });

    expect(pelzanie).toBeCloseTo(reczne.reduce((a, b) => a + b, 0), 3);
    expect(pelzanie).toBeGreaterThan(20);
  });

  it('dokłada się do zwykłego osiadania i nie zmienia jego zasięgu', () => {
    const [torf, glina] = [przebieg('torf'), przebieg('glina')];

    expect(glina.pelzanie).toBe(0);
    expect(torf.zasieg).toBe(glina.zasieg);
    expect(torf.s - torf.pelzanie).toBeCloseTo(glina.s, 9);
    expect(torf.warstewki.reduce((suma, w) => suma + w.pelzanie, 0)).toBeCloseTo(torf.pelzanie, 9);
  });

  it('gdy stopa waży tyle, co zdjęty grunt, nic nowego nie zaczyna pełzać', () => {
    expect(przebieg('torf', CIEZAR * SPOD).pelzanie).toBe(0);
  });

  it('warunek osiadania liczy się razem z pełzaniem, a kroki pokazują obie części', () => {
    const [zTorfem, zGlina] = [profil('torf'), profil('glina')].map((dane) => ({ dane, wynik: policzStope(dane) }));

    const s = zTorfem?.wynik.sprawdzenia.find((q) => q.id === 'osiadanieStopy');

    const kroki = zTorfem && krokiStopy(zTorfem.dane, zTorfem.wynik).find((r) => r.id === 'osiadanie')?.czesci[0]?.kroki;

    expect(s?.wartosc).toBeCloseTo((zGlina?.wynik.osiadanie?.s ?? 0) + (zTorfem?.wynik.osiadanie?.pelzanie ?? 0), 9);
    expect(kroki?.find((k) => k.symbol === 's_c')?.wynik).toBe(zTorfem?.wynik.osiadanie?.pelzanie);
    expect(kroki?.at(-1)?.wynik).toBe(s?.wartosc);
    expect(s?.nieObejmuje.map((q) => q.id)).toEqual(['roznicaOsiadan', 'sasiednieStopy']);
  });
});
