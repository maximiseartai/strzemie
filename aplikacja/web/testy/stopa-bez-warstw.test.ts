import { zastrzezenieStop, zastrzezenieStopy } from '@strzemie/edycja/zastrzezenia';
import type { Grunt } from '@strzemie/silnik';
import { wymagane } from '@strzemie/silnik/krotki';
import { stropHali } from '@strzemie/strop';
import type { Uklad } from '@strzemie/uklady';
import { describe, expect, it } from 'vitest';

import { policzona, startowaStopa, stopaZ, zmienElement } from '../src/stopa/model.ts';
import { naWarstwy } from '../src/stopa/profil.ts';
import { naLiscie, odpowiedz } from '../src/stopa/slowa.ts';

const PARAMETRY: Grunt = { rodzaj: 'parametry', ciezar: 19, fi: 31, c: 0, tarcie: 18, woda: 2 };

const SLABSZA: Grunt = { ...PARAMETRY, slabsza: { strop: 2.4, ciezar: 19, fi: 12, c: 15 } };

const W_SPODZIE: Grunt = { ...PARAMETRY, slabsza: { strop: 1, ciezar: 19, fi: 18, c: 20 } };

const zGruntem = (grunt: Grunt): Uklad => zmienElement(startowaStopa(), { grunt });

function wynik(u: Uklad) {
  const r = policzona(u);

  if (!r.ok) throw new Error('Stopa się nie policzyła.');

  return r.wynik;
}

const osiadanie = (u: Uklad) => wymagane(wynik(u).osiadanie, 'osiadanie');

describe('stopa bez podanych warstw', () => {
  it.each([['podany opór', stopaZ(startowaStopa()).grunt], ['kąt i spójność', PARAMETRY], ['słabsza warstwa głębiej', SLABSZA], ['słabsza warstwa już w spodzie', W_SPODZIE]] as const)('%s: po „Wpisz warstwy” stoi grunt, który program przyjął, a osiadanie zostaje to samo', (_, grunt) => {
    const [przed, po] = [zGruntem(grunt), naWarstwy(zGruntem(grunt))];

    expect(osiadanie(przed).przyjete.length).toBeGreaterThan(0);
    expect(stopaZ(po).grunt.rodzaj).toBe('profil');
    expect(osiadanie(po).przyjete).toEqual([]);
    expect(osiadanie(po).s).toBeCloseTo(osiadanie(przed).s, 6);
    expect(odpowiedz(policzona(po)).pod).not.toContain('z tablic');
  });

  it('gdy przyjęty grunt osiada za bardzo, stopa nie jest zła, ale odpowiedź pyta o warstwy, a warunek stoi na liście', () => {
    const ciasno = zmienElement(startowaStopa(), { opcje: { ...stopaZ(startowaStopa()).opcje, najwiekszeOsiadanie: 2 } });
    const { zdanie, pod, zle } = odpowiedz(policzona(ciasno));

    expect(zle).toBeNull();
    expect(zdanie).toBe('Bez osiadania stopa spełnia warunki');
    expect(pod).toMatch(/Osiadanie w gruncie z tablic, \d+,\d\u202Fmm, przekracza 2,0\u202Fmm\. Wpisz warstwy z badań podłoża\.$/);
    expect(naLiscie(wynik(ciasno).sprawdzenia).map(({ id }) => id)).toContain('osiadanieStopy');
  });

  it('agent i strop mówią o założeniu, a nie że program osiadania nie sprawdza', () => {
    const stopy = stropHali().elementy.filter(({ rodzaj }) => rodzaj === 'stopa');

    expect(zastrzezenieStopy(wynik(startowaStopa()))).toMatch(/^Nie podano warstw gruntu, więc osiadanie, .* Program nie sprawdza różnicy osiadań\.$/);
    expect(zastrzezenieStop(stopy)).toMatch(/^Nie podano warstw gruntu, więc osiadanie stóp jest dla najbardziej ściśliwego gruntu z tablic/);
    expect(zastrzezenieStop([])).toBeNull();
  });
});
