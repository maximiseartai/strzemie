import { it } from 'vitest';

import { PARAMETRY_LICZONE, type LiczoneW } from '@strzemie/silnik';

import { porownajPomiary, type Pomiar } from '../../silnik/testy/parametry-krajowe-pomoc.ts';
import { PRZECHYL } from '../src/przechyl-wg-normy.ts';

const POMIARY: Readonly<Record<LiczoneW<'uklady'>, Pomiar>> = {
  przechyl: () => ({ rama: PRZECHYL.zelbet.kat({ H: 4, m: 1 }).theta }),
};

it('przechył ramy żelbetowej ma polską wartość θ_0, 5.2(5)', () => {
  porownajPomiary(POMIARY.przechyl, PARAMETRY_LICZONE.przechyl.polska);
});
