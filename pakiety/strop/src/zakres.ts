import type { Grunt } from '@strzemie/silnik';

import { bryla } from './na-uklad.ts';
import type { Element } from './schemat.ts';

export const gruntyStop = (elementy: readonly Element[]): Grunt[] => elementy.flatMap((e) => (e.rodzaj === 'stopa' ? [bryla(e.stopa, null).grunt] : []));
