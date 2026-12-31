import type { Plyta } from '@strzemie/silnik';
import { expect, it } from 'vitest';

import { dobierzStrop, zTeczka } from '../src/index.ts';

import { wroclaw, zmienElement } from './pomoc.ts';
import { poZapisie, stany, strzemionaPodciagu } from './slup-i-stopa-pomoc.ts';

const ZA_DUZO_KN_NA_M2 = 60;

const przeciazona = (plyta: Plyta): Plyta => ({
  ...plyta,
  obciazenia: plyta.obciazenia.map((o) => (o.rodzaj === 'liniowe' && o.dzialanie !== 'G' ? { ...o, q1: ZA_DUZO_KN_NA_M2, q2: ZA_DUZO_KN_NA_M2 } : o)) as Plyta['obciazenia'],
});

it('żebra tak ciężkie, że żadne strzemiona ich nie podniosą: podciąg zostaje przekroczony, a strop dalej da się zapisać', () => {
  const t = dobierzStrop(zmienElement(wroclaw(), 'plyta', (e) => (e.rodzaj === 'plyta' ? { ...e, plyta: przeciazona(e.plyta) } : e)), 'prety');

  expect(strzemionaPodciagu(t).every((s) => s.rozstaw >= 50)).toBe(true);
  expect(stany(t)).toMatchObject({ podciag: 'przekroczony' });
  expect(zTeczka.safeParse(poZapisie(t)).success).toBe(true);
});
