import type { Pomiar } from '../../silnik/testy/szybkosc.ts';
import { kolejka } from '../src/index.ts';
import { NAZWY_TEMATOW, temat } from './pomoc.ts';

const WARIANTOW = 12;

export const POMIARY: readonly Pomiar[] = NAZWY_TEMATOW.map((nazwa) => ({
  nazwa: `${WARIANTOW} wariantów zadania ${nazwa}`,
  granicaMs: (2000 * WARIANTOW) / 240,
  przygotuj: () => {
    const zadanie = temat(nazwa);

    return {
      praca: () => {
        kolejka(zadanie).doNumeru(WARIANTOW);
      },
    };
  },
}));
