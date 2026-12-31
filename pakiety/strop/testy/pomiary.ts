import type { Pomiar } from '../../silnik/testy/szybkosc.ts';
import { dwaWarianty, policzSily, przelicz, stanElementu, teczkaZRzutu, zalozeniaDomyslne } from '../src/index.ts';
import { wroclaw, zGruboscia } from './pomoc.ts';

const GRUBOSCI = 21;

export const POMIARY: readonly Pomiar[] = [
  {
    nazwa: 'siły całej hali 27 × 18 m i stany elementów po zmianie płyty',
    granicaMs: 8,
    przygotuj: () => {
      const teczka = teczkaZRzutu(dwaWarianty({ dlugosc: 27, szerokosc: 18, brzeg: 'slupy' })[0], zalozeniaDomyslne());

      const { sprawdzone } = przelicz(teczka);

      return {
        praca: (nr) => {
          const nowa = zGruboscia(teczka, 100 + (nr % GRUBOSCI));

          const sily = policzSily(nowa);

          return nowa.elementy.map(({ id }) => stanElementu(nowa, sily, sprawdzone, id));
        },
      };
    },
  },
  {
    nazwa: 'łańcuch pięciu elementów ze wszystkimi sprawdzeniami po zmianie płyty',
    granicaMs: 60,
    przygotuj: () => {
      let strop = przelicz(wroclaw());

      return {
        praca: (nr) => {
          strop = przelicz(zGruboscia(strop.teczka, 100 + (nr % GRUBOSCI)), strop);
        },
      };
    },
  },
];
