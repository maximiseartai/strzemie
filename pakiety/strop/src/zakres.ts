import { zakresStopy, type CzegoNieObejmuje } from '@strzemie/silnik';

import { bryla } from './na-uklad.ts';
import type { Element } from './schemat.ts';

export function najdluzszyZakresStop(elementy: readonly Element[]): CzegoNieObejmuje | null {
  return elementy.reduce<CzegoNieObejmuje | null>((najdluzszy, e) => {
    if (e.rodzaj !== 'stopa') {
      return najdluzszy;
    }

    const zakres = zakresStopy(bryla(e.stopa, null));

    return najdluzszy === null || zakres.length > najdluzszy.length ? zakres : najdluzszy;
  }, null);
}
