import type { Pomiar, PracaDoZmierzenia } from '../../silnik/testy/szybkosc.ts';
import {
  nitki,
  podpowiedzKratownice,
  policz,
  policzKratownice,
  polePlyty,
  poleTarczy,
  stanPlyty,
  stanTarczy,
  trajektorie,
} from '../src/index.ts';
import { zbrojeniePlytyWStanach, zbrojenieTarczyWStanach } from '../src/zbrojenie.ts';
import { belkaSciana, okno, plyta, prostokat } from './pomoc.ts';

const POLOZEN_OTWORU = 40;

function scianaZOtworem(nr: number) {
  return belkaSciana({ otwory: [okno(1.5 + 0.02 * (nr % POLOZEN_OTWORU), 1, 1.5, 1.2)] });
}

function plytaZOtworem(podpora: { readonly tylkoDociska?: true }): PracaDoZmierzenia {
  const podpory = (['dol', 'prawa', 'gora', 'lewa'] as const).map((krawedz) => ({
    id: krawedz,
    rodzaj: 'krawedz' as const,
    krawedz,
    ugiecie: 'zablokowany' as const,
    obrot: 'wolny' as const,
    ...podpora,
  }));

  return {
    praca: (nr) => {
      const wynik = policz(
        plyta({
          obrys: prostokat(6, 5),
          otwory: [okno(1.5 + 0.02 * (nr % POLOZEN_OTWORU), 1.5, 1.2, 1)],
          podpory,
          obciazenia: [{ id: 'q', rodzaj: 'powierzchniowe', przypadek: 'P', q: 10 }],
        }),
      );

      if (!wynik.ok) {
        throw new Error('Płyta ma się dać policzyć.');
      }

      const stan = stanPlyty(wynik, [1]);

      return [polePlyty(wynik, stan, 'Mx'), zbrojeniePlytyWStanach(wynik, [stan])];
    },
  };
}

export const POMIARY: readonly Pomiar[] = [
  {
    nazwa: 'ściana z otworem, trajektorie, nitki, zbrojenie i kratownica',
    granicaMs: 40,
    przygotuj: () => {
      const start = policz(scianaZOtworem(0));

      const kratownica = start.ok ? podpowiedzKratownice(start, stanTarczy(start, [1]), [1]) : null;

      if (kratownica === null) {
        throw new Error('Ściana ma mieć kratownicę.');
      }

      return {
        praca: (nr) => {
          const sciana = scianaZOtworem(nr);

          const wynik = policz(sciana);

          if (!wynik.ok) {
            throw new Error('Ściana ma się dać policzyć.');
          }

          const stan = stanTarczy(wynik, [1]);

          return [
            poleTarczy(wynik, stan, 'sigma2'),
            trajektorie(wynik, stan),
            nitki(wynik, stan, [1]),
            zbrojenieTarczyWStanach(wynik, [stan]),
            policzKratownice(sciana, [1], kratownica),
          ];
        },
      };
    },
  },
  { nazwa: 'płyta z otworem i zbrojenie', granicaMs: 50, przygotuj: () => plytaZOtworem({}) },
  { nazwa: 'płyta z otworem, która unosi się z podpór', granicaMs: 100, przygotuj: () => plytaZOtworem({ tylkoDociska: true }) },
];
