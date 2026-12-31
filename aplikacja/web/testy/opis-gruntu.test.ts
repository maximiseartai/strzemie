import { createElement, Fragment } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ProfilGruntu } from '@strzemie/silnik';
import { liczbaZTekstu } from './liczba-z-tekstu.ts';
import { sekcjePozycji } from '../src/opis/pozycja.tsx';
import { kartkaRamy } from '../src/opis/rama/pozycje.tsx';
import { opisRamy } from '../src/opis/rama/tresc.ts';
import { startowaStopa, zmienElement } from '../src/stopa/model.ts';

const PROFIL: ProfilGruntu = {
  rodzaj: 'profil', woda: 1.6,
  warstwy: [
    { rodzaj: 'piasekDrobny', strop: 0, ciezar: 17.5, ciezarPodWoda: 9.5, fi: 30, c: 0, M0: 62 },
    { rodzaj: 'glinaPiaszczysta', strop: 2.4, ciezar: 20.5, ciezarPodWoda: 10.8, fi: 18, c: 25, cu: 60, M0: 30 },
    { rodzaj: 'piasekSredni', strop: 5, ciezar: 18, ciezarPodWoda: 10, fi: 33, c: 0, M0: 95 },
  ],
};

function kartka(grunt: ProfilGruntu, pelne: boolean): string {
  const o = opisRamy(zmienElement(startowaStopa(), { grunt }));
  const p = o.pozycje.find((q) => q.element.rodzaj === 'stopa')!;
  const sekcje = sekcjePozycji({ p: kartkaRamy(o, p, pelne), pelne, zapisLiter: 'mi', szerokosc: 657 });

  return renderToStaticMarkup(createElement(Fragment, null, ...sekcje.map((s) => s.tresc)));
}

const tabela = (html: string, nazwa: string): string[][] => {
  const [, tresc = ''] = new RegExp(`<table aria-label="${nazwa}"[^>]*>(.*?)</table>`).exec(html) ?? [];

  return [...tresc.matchAll(/<tr[^>]*>(.*?)<\/tr>/g)].map(([, w]) => [...w!.matchAll(/<t[hd][^>]*>(.*?)<\/t[hd]>/g)].map(([, k]) => k!.replaceAll(/<[^>]+>/g, '')));
};

const GRUNT = 'Grunt od terenu w głąb, wartości charakterystyczne';

const OSIADANIE = 'Osiadanie warstewka po warstewce';

describe('stopa na trzech warstwach z wodą na kartce', () => {
  it('warstwy stoją w tabeli od terenu w głąb, każda ze swoimi parametrami, a pod nią woda', () => {
    const html = kartka(PROFIL, false);

    expect(tabela(html, GRUNT)).toEqual([
      ['Grunt', 'Od, m', 'Do, m', 'γ, kN/m³', 'γ′, kN/m³', 'φ′, °', 'c′, kPa', 'cu, kPa', 'M0, MPa'],
      ['Piasek drobny', '0,00', '2,40', '17,5', '9,5', '30,0', '0,0', '–', '62,0'],
      ['Glina piaszczysta', '2,40', '5,00', '20,5', '10,8', '18,0', '25,0', '60,0', '30,0'],
      ['Piasek średni', '5,00', '–', '18,0', '10,0', '33,0', '0,0', '–', '95,0'],
    ]);
    expect(html).toContain('Woda 1,6 m pod terenem.');
  });

  it('kolumny, której żadna warstwa nie ma, nie widać', () => {
    const bezModulu = { ...PROFIL, warstwy: PROFIL.warstwy.map(({ M0: _M0, cu: _cu, ...w }) => w) };

    expect(tabela(kartka(bezModulu, false), GRUNT)[0]).toEqual(['Grunt', 'Od, m', 'Do, m', 'γ, kN/m³', 'γ′, kN/m³', 'φ′, °', 'c′, kPa']);
  });

  it('pełne kroki, które odsyłają do tabeli warstewek, mają ją na kartce, a jej suma to osiadanie z warunku', () => {
    const html = kartka(PROFIL, true);
    const wiersze = tabela(html, OSIADANIE).slice(1);
    const suma = wiersze.reduce((s, w) => s + liczbaZTekstu(w.at(-1)!), 0);

    expect(html).toContain('Reszta warstewek stoi w tabeli');
    expect(wiersze[0]!.slice(0, 3)).toEqual(['1,20', '1,45', 'Piasek drobny']);
    expect(wiersze.map((w) => w[0]).slice(1)).toEqual(wiersze.map((w) => w[1]).slice(0, -1));
    expect(html).toContain('Razem s = 5,65 mm');
    expect(Math.abs(suma - 5.65)).toBeLessThan(0.005 * wiersze.length);
    expect(tabela(kartka(PROFIL, false), OSIADANIE)).toEqual([]);
  });
});
