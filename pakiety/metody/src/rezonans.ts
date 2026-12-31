import type { Drgania } from './drgania.ts';

export interface GraniceStrefy {
  od: number;
  do: number;
}

export interface ZrodloStrefy extends GraniceStrefy {
  zrodlo: string;
  url: string | null;
}

export const ZRODLA_STREFY: readonly [ZrodloStrefy, ...ZrodloStrefy[]] = [
  { od: 0.8, do: 1.2, zrodlo: 'wykład z dynamiki budowli, strona 9', url: 'https://przemyslaw.litewka.pracownik.put.poznan.pl/dynamika2.pdf' },
  { od: 0.75, do: 1.25, zrodlo: 'projekty z drgań na zajęciach z mechaniki budowli w Poznaniu', url: null },
];

export const najszerszaStrefa = (zrodla: readonly GraniceStrefy[]): GraniceStrefy => ({
  od: Math.min(...zrodla.map((z) => z.od)),
  do: Math.max(...zrodla.map((z) => z.do)),
});

export const STREFA_REZONANSU = najszerszaStrefa(ZRODLA_STREFY);

export type PolozenieWobecRezonansu = 'w strefie' | 'na granicy' | 'poza strefą';

export interface OcenaPostaci {
  numer: number;
  omegaRadNaS: number;
  stosunek: number;
  strefaRadNaS: GraniceStrefy;
  polozenie: PolozenieWobecRezonansu;
}

export interface OcenaRezonansu {
  postacie: OcenaPostaci[];
  najblizsza: OcenaPostaci;
}

const ulamekDrogiDoGranicy = (stosunek: number, strefa: GraniceStrefy): number =>
  stosunek < 1 ? (1 - stosunek) / (1 - strefa.od) : (stosunek - 1) / (strefa.do - 1);

const lezyWStrefie = (stosunek: number, strefa: GraniceStrefy): boolean => ulamekDrogiDoGranicy(stosunek, strefa) <= 1 + 1e-9;

function polozenie(stosunek: number): PolozenieWobecRezonansu {
  if (!lezyWStrefie(stosunek, STREFA_REZONANSU)) return 'poza strefą';

  return ZRODLA_STREFY.every((zrodlo) => lezyWStrefie(stosunek, zrodlo)) ? 'w strefie' : 'na granicy';
}

const drogaDoStrefy = (ocena: OcenaPostaci): number => ulamekDrogiDoGranicy(ocena.stosunek, STREFA_REZONANSU);

export function ocenRezonans({ postacie }: Pick<Drgania, 'postacie'>, pRadNaS: number): OcenaRezonansu {
  const oceny = postacie.map(({ omega }, i): OcenaPostaci => {
    const stosunek = pRadNaS / omega;

    return {
      numer: i + 1,
      omegaRadNaS: omega,
      stosunek,
      strefaRadNaS: { od: STREFA_REZONANSU.od * omega, do: STREFA_REZONANSU.do * omega },
      polozenie: polozenie(stosunek),
    };
  });

  return { postacie: oceny, najblizsza: oceny.reduce((a, b) => (drogaDoStrefy(b) < drogaDoStrefy(a) ? b : a)) };
}
