import type { Model, PolaStanu, Proba } from '@strzemie/silnik';
import { polaZerowe } from '../scena/pola-zerowe.ts';
import { rysyBelki, type Rysa } from '../scena/rysy.ts';
import { wymagane } from '@strzemie/silnik/krotki';

export interface ObrazBelki {
  pola: PolaStanu;
  rysy: readonly Rysa[];
}

export function odCiezaruWlasnego(model: Model, proba: Proba | null): ObrazBelki {
  if (!proba) return { pola: polaZerowe(model.projekt, model.x.length), rysy: [] };

  return { pola: wymagane(proba.kroki[0], 'krok').pola, rysy: rysyBelki(model, proba.rysy, wymagane(proba.kroki.at(-1), 'krok').pola.sily) };
}
