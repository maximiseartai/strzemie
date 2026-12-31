import { slupStartowy, zmienSily } from '@strzemie/edycja/slup';
import { wymagane } from '@strzemie/silnik/krotki';
import { dobierzZbrojenieSlupa, ID_SLUPA } from '@strzemie/uklady';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';

import { dobierz, wezPropozycje } from '../src/slup/dobor.ts';
import { Dobor } from '../src/slup/Odpowiedz.tsx';
import { wynikSlupa } from '../src/slup/wynik.ts';
import { cofnijNaEkranie, otworzTresc, ponowNaEkranie } from '../src/stan/dokument.ts';
import { useUklad } from '../src/stan/uklad.ts';

const uklad = () => wymagane(useUklad.getState().uklad, 'słup na ekranie');

const wybrana = (idPreta = ID_SLUPA): number | null => {
  const przyciski = [...renderToStaticMarkup(createElement(Dobor, { uklad: uklad(), idPreta })).matchAll(/aria-pressed="(?<wzieta>true|false)"/gu)].map(({ groups }) => groups?.wzieta === 'true');

  return przyciski.length === 0 ? null : przyciski.indexOf(true);
};

it('bierzesz drugą propozycję zbrojenia i cofasz: wybór zostaje na ekranie i wskazuje pierwszą', () => {
  otworzTresc(zmienSily(slupStartowy(), 0, { N: 1000, dol: 0 }), null);
  const w = wynikSlupa(uklad(), ID_SLUPA);

  if (!w.ok) throw new Error('Słup się nie liczy.');
  const { propozycje } = dobierzZbrojenieSlupa(w.s);
  expect(propozycje.length).toBeGreaterThan(1);
  expect(wybrana()).toBeNull();

  dobierz(w, ID_SLUPA);
  wezPropozycje(propozycje, 1, ID_SLUPA);
  expect(wybrana()).toBe(1);
  expect(wybrana('inny słup')).toBeNull();

  cofnijNaEkranie();
  expect(wybrana()).toBe(0);
  cofnijNaEkranie();
  expect(wybrana()).toBeNull();
  ponowNaEkranie();
  expect(wybrana()).toBe(0);
});
