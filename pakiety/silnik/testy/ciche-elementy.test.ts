import { expect, it } from 'vitest';

import { analizujPlyte, nowaPlyta, type Plyta } from '../src/index.ts';

import { belkiBezCichychElementow, liczby } from './ciche-elementy-belki.ts';
import { cicheElementy, innaSztywnosc, listaElementow, mocniejszeObciazenie, type Badanie } from './ciche-elementy.ts';
import { liniowe, losowe, przegubowe, sila } from './pomoc.ts';

type PretyPlyty = Plyta['zbrojenie']['prety'][number];

const grubszePrety = (prety: PretyPlyty): PretyPlyty => ({ ...prety, srednica: 1.5 * prety.srednica });

const LISTY_PLYTY: Badanie<Plyta>['listy'] = [
  listaElementow('obciazenia', (p) => p.obciazenia, mocniejszeObciazenie),
  listaElementow('belka.podpory', (p) => p.belka.podpory, innaSztywnosc),
  listaElementow('zbrojenie.prety', (p) => p.zbrojenie.prety, grubszePrety),
];

const policzPlyte: Badanie<Plyta>['policz'] = (plyta) => {
  const w = analizujPlyte(plyta);

  return w.ok ? { liczby: liczby(w.analiza), uwagi: w.analiza.uwagi } : null;
};

for (const zestaw of [1, 2]) {
  belkiBezCichychElementow(zestaw, false);
}

it('płyta: tak samo', () => {
  const r = losowe(4);

  for (let k = 0; k < 15; k++) {
    const p = nowaPlyta();
    const L = p.belka.dlugosc;
    p.belka.podpory = przegubowe([0, 2.4, r.z([4, L])], { szerokosc: 200 });
    p.obciazenia.push(sila('P', 'A', r.miedzy(0, 1.3) * L, 5), liniowe('l', 'A', 3, r.miedzy(0, 1.1) * L, 1.5 * L));
    p.zbrojenie.prety.push({ id: 'x', polozenie: r.z(['dol', 'gora']), srednica: 10, rozstaw: 200, odX: r.miedzy(0, 1.2) * L, doX: 1.4 * L });

    expect(cicheElementy({ dokument: p, listy: LISTY_PLYTY, policz: policzPlyte }), `płyta ${k}`).toEqual([]);
  }
});
