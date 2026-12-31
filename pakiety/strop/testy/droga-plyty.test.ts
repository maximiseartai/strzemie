import { it } from 'vitest';
import { swieciTylkoToCoZmienia } from './droga-stropu.ts';

it.each([1, 2])('płyta w stropie %i: zmienia się dokładnie to, co świeci, aż do warstw podłogi', (ziarno) => swieciTylkoToCoZmienia({ element: 'plyta', nr: 0 }, ziarno));
