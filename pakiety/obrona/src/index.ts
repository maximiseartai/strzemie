import type { Uklad } from '@strzemie/uklady';
import { wybierzElementy, type Broniony } from './elementy.ts';
import { jestJednoznaczne, type Pytanie } from './pytanie.ts';
import { pytaniaRygla } from './rygiel.ts';
import { pytaniaSlupa } from './slup.ts';
import { pytaniaSniegu } from './snieg.ts';
import { pytaniaStopy } from './stopa.ts';

export { mozliweElementy, wybierzElementy, type Broniony, type MozliwyElement } from './elementy.ts';

export { kierunek, liczbyZmiany, ocen, odpowiedzSlownie, opcje, wlasciwyNr, type Kierunek, type Ocena, type Odpowiedz, type OdpowiedzStudenta, type Pytanie, type Skladnik, type WidokZmiany, type Zmiana } from './pytanie.ts';

export { PYTAN_W_ROZMOWIE, ulozRozmowe } from './rozmowa.ts';

export { type LiczbaZMiejscem, type Miejsce, type RodzajElementu, type Slad } from './slad.ts';

export type { Zdanie } from './zdanie.ts';

export function czesciPytan(u: Uklad, { rygiel, slup, stopa }: Broniony = wybierzElementy(u)): readonly (() => Pytanie[])[] {
  const czesci = [() => (rygiel === null ? [] : pytaniaRygla(u, rygiel)), () => (slup === null ? [] : pytaniaSlupa(u, slup)), () => (stopa === null ? [] : pytaniaStopy(u, stopa)), () => pytaniaSniegu(u)];

  return czesci.map((czesc) => () => czesc().filter(jestJednoznaczne));
}

export const zadajPytania = (u: Uklad, wybrane?: Broniony): Pytanie[] => czesciPytan(u, wybrane).flatMap((czesc) => czesc());
