import { expect, it } from 'vitest';
import { cicheElementy, innaSztywnosc, listaElementow, mocniejszeObciazenie, type Badanie } from '../../silnik/testy/ciche-elementy.ts';
import { policzUklad, type Uklad } from '../src/index.ts';
import { losowyUklad } from './losowy-uklad.ts';
import { losowe } from './pomoc.ts';

const policz: Badanie<Uklad>['policz'] = (u) => {
  const w = policzUklad(u);

  return w.ok ? { liczby: w.stany.flatMap((s) => [...s.ruch, ...s.reakcje, ...s.konce]), uwagi: w.uwagi } : null;
};

const LISTY: Badanie<Uklad>['listy'] = [
  listaElementow('wezly', (u) => u.wezly, innaSztywnosc),
  listaElementow('obciazenia', (u) => u.obciazenia, mocniejszeObciazenie),
];

it.each([['płaska', false, false], ['przestrzenna', true, false], ['kratownica', false, true]] as const)('rama %s: każda podpora i każde obciążenie wchodzi do rachunku albo program o nim mówi', (_, przestrzen, kratownica) => {
  let stoi = 0;

  for (let k = 0; k < 60; k++) {
    const u = losowyUklad(200 + k, { przestrzen, kratownica });
    const r = losowe(k);
    const [a, b] = [r.z(u.prety), r.z(u.prety)];
    u.obciazenia.push(
      { id: 'zawsze', przypadek: 'A', rodzaj: 'silaWezla', wezel: u.wezly.at(-1)!.id, P: 10, pochylenie: 30 },
      { id: 'poza', przypadek: 'A', prety: [a.id], rodzaj: 'sila', x: r.miedzy(0, 12), P: 20 },
      { id: 'dlugie', przypadek: 'B', prety: [b.id], rodzaj: 'liniowe', x1: r.miedzy(0, 6), x2: 9, q1: 5, q2: 3 },
    );
    stoi += Number(policz(u) !== null);
    expect(cicheElementy({ dokument: u, listy: LISTY, policz }), `rama ${k}`).toEqual([]);
  }

  expect(stoi).toBeGreaterThan(20);
});
