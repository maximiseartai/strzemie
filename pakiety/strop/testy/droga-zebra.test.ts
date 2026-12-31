import { it } from 'vitest';
import { swieciTylkoToCoZmienia } from './droga-stropu.ts';

it.each([1, 2])('żebro w stropie %i: zmienia się dokładnie to, co świeci, aż do warstw podłogi', (ziarno) => swieciTylkoToCoZmienia({ element: 'zebro', nr: 1 }, ziarno));
