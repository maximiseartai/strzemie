import { expect, it } from 'vitest';

import { limitCzasu } from '../../../pakiety/silnik/testy/szybkosc.ts';
import { Swiat, zbudujStrone } from './symulacja/swiat.ts';

const OTWARC = 25;

const NAJDLUZEJ_MS = 13;

it('otwarcie strony niczego nie liczy na zapas', async () => {
  const swiat = new Swiat(await zbudujStrone(), 1, { zgubioneZapytania: 0, zgubioneOdpowiedzi: 0, najwolniej: 1 });

  const czasy = Array.from({ length: OTWARC }, () => {
    const start = performance.now();
    swiat.otworz();

    return performance.now() - start;
  });

  expect(Math.min(...czasy)).toBeLessThan(limitCzasu(NAJDLUZEJ_MS));
});
