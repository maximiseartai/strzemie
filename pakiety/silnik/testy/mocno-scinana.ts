import type { Projekt } from '../src/index.ts';

import { belkaNaPodporach, liniowe, type losowe } from './pomoc.ts';

export type Los = ReturnType<typeof losowe>;

export const mocnoScinana = (r: Los, zmien: (p: Projekt) => void = () => {}): Projekt => {
  const przesla = Array.from({ length: r.z([1, 1, 2, 3]) }, () => r.miedzy(2.5, 6));
  const osie = [0];

  for (const przeslo of przesla) {
    osie.push(Math.round((osie.at(-1)! + przeslo) * 100) / 100);
  }

  const L = osie.at(-1)!;

  return belkaNaPodporach(osie, L, [liniowe('g', 'G', r.miedzy(60, 330), 0, L)], (p) => {
    p.przekroj = { ksztalt: 'prostokat', b: r.z([200, 250, 300]), h: r.z([400, 500, 600]) };
    p.materialy.beton = r.z(['C20/25', 'C25/30', 'C30/37']);

    for (const s of p.belka.podpory) s.szerokosc = r.z([200, 300, 400]);

    for (const g of p.zbrojenie.prety) Object.assign(g, { srednica: 32, liczba: 4 });
    Object.assign(p.zbrojenie.strzemiona[0]!, { srednica: r.z([8, 10, 12]), ramiona: r.z([2, 4]), rozstaw: r.z([60, 80, 100, 125, 150, 200, 250, 300]) });
    zmien(p);
  });
};
