import type { Pomiar } from '../../silnik/testy/szybkosc.ts';

import { cel } from '../src/cel.ts';
import { nowyDokument } from '../src/nowy.ts';

const POLOZEN_OTWORU = 40;

export const POMIARY: readonly Pomiar[] = [
  {
    nazwa: 'werdykt i liczby ściany z otworem w narzędziu stan',
    granicaMs: 400,
    przygotuj: () => ({
      praca: (nr) => {
        const sciana = cel(cel(nowyDokument('sciana', {}, undefined)).ustaw('otwory.O1.x', 1 + 0.02 * (nr % POLOZEN_OTWORU)));

        return [sciana.rachunek(), sciana.liczby()];
      },
    }),
  },
];
