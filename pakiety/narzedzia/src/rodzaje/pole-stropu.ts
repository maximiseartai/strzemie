import type { Json } from '@strzemie/edycja/json';
import { OPIS_UZYTKOWANIA, type Strop } from '@strzemie/silnik';
import { przyjmij, ustawPole } from '../sciezka.ts';
import { zStropRygla } from './schematy.ts';

export function ustawPoleStropu(strop: Strop, kroki: readonly string[], wartosc: Json): Strop {
  const po = przyjmij(ustawPole(strop, kroki, wartosc), zStropRygla);

  return kroki.length === 1 && kroki[0] === 'uzytkowanie' ? { ...po, q: OPIS_UZYTKOWANIA[po.uzytkowanie].q } : po;
}
