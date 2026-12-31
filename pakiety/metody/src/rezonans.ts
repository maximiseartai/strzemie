import type { Drgania } from './drgania.ts';

export interface GraniceStrefy {
  od: number;
  do: number;
}

export type IdStrefy = 'zajecia' | 'wyklad' | 'kolokwium';

export interface ZrodloStrefy {
  granice: GraniceStrefy;
  iloraz: 'p/ω' | 'ω/p';
  zrodlo: string;
  url: string | null;
}

export const ZRODLA_STREFY: Record<IdStrefy, ZrodloStrefy> = {
  zajecia: { granice: { od: 0.75, do: 1.25 }, iloraz: 'p/ω', zrodlo: 'projekty z drgań na zajęciach z mechaniki budowli w Poznaniu', url: null },
  wyklad: { granice: { od: 0.8, do: 1.2 }, iloraz: 'p/ω', zrodlo: 'wykład z dynamiki budowli, strona 9', url: 'https://przemyslaw.litewka.pracownik.put.poznan.pl/dynamika2.pdf' },
  kolokwium: { granice: { od: 0.8, do: 1.2 }, iloraz: 'ω/p', zrodlo: 'kolokwia z mechaniki budowli w Poznaniu', url: null },
};

export const STREFA_DOMYSLNA: IdStrefy = 'zajecia';

export const wzgledemOmegi = ({ granice, iloraz }: Pick<ZrodloStrefy, 'granice' | 'iloraz'>): GraniceStrefy =>
  iloraz === 'p/ω' ? granice : { od: 1 / granice.do, do: 1 / granice.od };

export const najszerszaStrefa = (strefy: readonly GraniceStrefy[]): GraniceStrefy => ({
  od: Math.min(...strefy.map((s) => s.od)),
  do: Math.max(...strefy.map((s) => s.do)),
});

export const NAJSZERSZA_STREFA = najszerszaStrefa(Object.values(ZRODLA_STREFY).map(wzgledemOmegi));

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

function polozenie(stosunek: number, wybrana: GraniceStrefy): PolozenieWobecRezonansu {
  if (lezyWStrefie(stosunek, wybrana)) return 'w strefie';

  return lezyWStrefie(stosunek, NAJSZERSZA_STREFA) ? 'na granicy' : 'poza strefą';
}

const drogaDoStrefy = (ocena: OcenaPostaci): number => ulamekDrogiDoGranicy(ocena.stosunek, NAJSZERSZA_STREFA);

export function ocenRezonans({ postacie }: Pick<Drgania, 'postacie'>, pRadNaS: number, strefa: IdStrefy = STREFA_DOMYSLNA): OcenaRezonansu {
  const wybrana = wzgledemOmegi(ZRODLA_STREFY[strefa]);

  const oceny = postacie.map(({ omega }, i): OcenaPostaci => {
    const stosunek = pRadNaS / omega;

    return {
      numer: i + 1,
      omegaRadNaS: omega,
      stosunek,
      strefaRadNaS: { od: wybrana.od * omega, do: wybrana.do * omega },
      polozenie: polozenie(stosunek, wybrana),
    };
  });

  return { postacie: oceny, najblizsza: oceny.reduce((a, b) => (drogaDoStrefy(b) < drogaDoStrefy(a) ? b : a)) };
}
