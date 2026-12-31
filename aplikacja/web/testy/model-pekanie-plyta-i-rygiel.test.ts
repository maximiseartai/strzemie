import { it } from 'vitest';

import { sprawdzKazdyRodzajKroku } from './pekanie-drogi.ts';

it.each(['płyta stropu', 'rygiel ramy'] as const)('%s: program po każdym rodzaju kroku pokazuje to samo co model', sprawdzKazdyRodzajKroku);
