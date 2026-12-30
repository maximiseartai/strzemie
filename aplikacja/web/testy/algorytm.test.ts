/** Ekran „Szybki algorytm”: belka z zestawu ma dać te same liczby co jej rekord, a belka, której algorytm nie zna, jedno zdanie. */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { RODZAJE_PODPOR, nowyProjekt, projektStartowy, PRZEKROJE_DOMYSLNE, type Obciazenie, type Projekt } from '@strzemie/silnik';
import { ALGORYTMY, szacuj } from '@strzemie/uproszczony';
import { jsonNaZestaw, rekordNaProjekt } from '@strzemie/zestaw';
import dane from '../src/algorytm/dane.json';
import Algorytm from '../src/algorytm/index.tsx';
import { porownaj, roznica, zdanie, type Porownana } from '../src/algorytm/porownaj.ts';

const { rekordy } = jsonNaZestaw(readFileSync(resolve(import.meta.dirname, '../../../eksperyment/zbiory/testowy.json'), 'utf8'));
const START = projektStartowy();
const zna = (p: Projekt) => {
  const wynik = porownaj(p);
  if (!wynik.zna) throw new Error(wynik.dlaczego);
  return wynik;
};
const wartosc = (t: readonly Porownana[], id: string) => t.find((w) => w.id === id)!;
const zObciazeniem = (zmiana: object): Projekt => ({ ...START, obciazenia: START.obciazenia.map((o) => (o.id === 'P-1' ? { ...o, ...zmiana } as Obciazenie : o)) });

describe('porównanie dla belki', () => {
  it('belka z zestawu daje liczby ze swojego rekordu: dokładne z silnika i szybkie z algorytmu', () => {
    const belki = rekordy.slice(0, 100).filter((r) => szacuj(r).odpowiada);
    expect(belki.length).toBeGreaterThan(90);
    for (const r of belki) {
      const { wielkosci, pominiete } = zna(rekordNaProjekt(r));
      expect(pominiete).toBeNull();
      expect(wielkosci.map((w) => w.id)).toEqual(['m_rd_knm', 'v_rd_kn', 'w_k_mm', 'f_mm']);
      const szybkie = ALGORYTMY.A(r);
      for (const { id, dokladnie, szybko } of wielkosci) {
        // Rekord ma pięć cyfr. Ugięcia dokładnego nie porównujemy, bo silnik liczy dziś także pełzanie nieliniowe, a zestaw go nie ma.
        if (id !== 'f_mm') expect(Math.abs(dokladnie - r[id]), `${r.id} ${id}`).toBeLessThanOrEqual(1e-4 * r[id]);
        expect(Math.abs(szybko - szybkie[id]), `${r.id} ${id}`).toBeLessThanOrEqual(5e-4 * szybkie[id]);
      }
    }
  });

  it('przy sile skupionej nie podaje ugięcia i mówi dlaczego', () => {
    const { wielkosci, pominiete } = zna(START);
    expect(wielkosci.map((w) => w.nazwa)).toEqual(['Zginanie', 'Ścinanie', 'Rysa']);
    expect(pominiete).toBe('Ugięcia nie podaje, bo zna je tylko przy obciążeniu równomiernym.');
  });

  it('skręcanie pojawia się dopiero, gdy coś skręca, i jest liczone osobno od ścinania', () => {
    const { wielkosci } = zna(zObciazeniem({ mimosrod: 150 }));
    expect(wielkosci.map((w) => w.nazwa)).toEqual(['Zginanie', 'Samo ścinanie', 'Samo skręcanie', 'Rysa']);
    expect(wartosc(wielkosci, 'v_rd_kn').dokladnie).toBe(wartosc(zna(START).wielkosci, 'v_rd_kn').dokladnie);
  });

  it('zdanie podaje największą różnicę zaokrągloną w górę, a źle rozpoznaną rysę nazywa wprost', () => {
    const w = (dokladnie: number, szybko: number): Porownana => ({ id: 'w_k_mm', nazwa: 'Rysa', format: 'rysa', dokladnie, szybko });
    const zdanieDla = (...wielkosci: Porownana[]) => zdanie({ zna: true, wielkosci, pominiete: null }, 2000).replaceAll(/\s/g, ' ');
    expect(zdanieDla(w(1, 1.001))).toBe('W tej belce szybki algorytm myli się najwyżej o 1%, ale testu na 2 000 belkach nie zdał.');
    expect(zdanieDla(w(1, 1.01), w(1, 0.879))).toContain('najwyżej o 13%');
    expect(zdanieDla(w(0.4, 0))).toContain('źle rozpoznaje rysę');
    expect([roznica(w(0, 0)), roznica(w(0.4, 0)), roznica(w(0, 0.1))]).toEqual([0, null, null]);
  });
});

describe('belka, której algorytm nie zna, dostaje jedno zdanie', () => {
  const zWymiarami = (b: number, h: number): Projekt => ({ ...START, przekroj: { ksztalt: 'prostokat', b, h } });
  it.each<[string, Projekt, RegExp]>([
    ['dwuteownik', { ...START, przekroj: PRZEKROJE_DOMYSLNE.dwuteowy }, /prostokątnym/],
    ['za wysoka', zWymiarami(300, 900), /od 300 do 800 mm, a ta ma 900 mm/],
    ['wspornik', { ...START, belka: { ...START.belka, podpory: [{ ...START.belka.podpory[0]!, wiezy: RODZAJE_PODPOR.utwierdzenie.wiezy }] } }, /oparte swobodnie/],
    ['siła z boku', zObciazeniem({ kat: 90 }), /prosto w dół/],
    ['siła w górę', zObciazeniem({ P: -5 }), /prosto w dół/],
    ['obciążenie wyjątkowe', zObciazeniem({ dzialanie: 'wyjatkowe' }), /wyjątkowych/],
    ['dawna stal', { ...START, materialy: { ...START.materialy, stalPodluzna: '34GS' } }, /500 MPa/],
    ['mocny beton', { ...START, materialy: { ...START.materialy, beton: 'C55/67' } }, /a tu jest C55\/67/],
    ['inny współczynnik', { ...START, parametry: { ...START.parametry, gammaC: 1.5 } }, /polskiego załącznika/],
    ['wilgotno', { ...START, srodowisko: { ...START.srodowisko, wilgotnosc: 80 } }, /suchym wnętrzu/],
    ['druga warstwa', { ...START, zbrojenie: { ...START.zbrojenie, prety: [...START.zbrojenie.prety, { ...START.zbrojenie.prety[0]!, id: 'dol-2', warstwa: 2 }] } }, /jedną warstwę/],
    ['bez strzemion', { ...START, zbrojenie: { ...START.zbrojenie, strzemiona: [] } }, /ze strzemionami/],
    ['bez obciążenia', { ...nowyProjekt(), ciezarWlasny: false, obciazenia: [] }, /a ta dźwiga 0%/],
  ])('%s', (_, projekt, wzor) => {
    const wynik = porownaj(projekt);
    expect(wynik).toEqual({ zna: false, dlaczego: expect.stringMatching(wzor) });
  });
});

it('strona mówi, że algorytm nie zdał testu, bo tak wyszło w ocenie', () => {
  expect(dane.wielkosci.filter((w) => w.spelnia)).toHaveLength(1);
  const tekst = renderToStaticMarkup(createElement(Algorytm)).replaceAll(/<[^>]+>/g, ' ').replaceAll(/\s+/g, ' ');
  expect(tekst).toContain('ale testu na 2 000 belkach nie zdał.');
  expect(tekst).toContain('zdane 1 z 5');
});
