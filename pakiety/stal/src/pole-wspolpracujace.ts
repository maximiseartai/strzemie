import type { PrzekrojDwuteowy } from './przekroj.ts';

export interface ScianaSmukla {
  szerokosc: number;
  grubosc: number;
  lambda: number;
  rho: number;
}

export interface PoleWspolpracujace {
  srodnik: ScianaSmukla;
  pas: ScianaSmukla;
  Aeff: number;
}

const K_SIGMA = { srodnik: 4, pas: 0.43 } as const;

type Ksztalt = Pick<ScianaSmukla, 'szerokosc' | 'grubosc'>;

const smuklosc = ({ szerokosc, grubosc }: Ksztalt, epsilon: number, ktora: keyof typeof K_SIGMA): number => szerokosc / grubosc / (28.4 * epsilon * Math.sqrt(K_SIGMA[ktora]));

function srodnikSciskany(ksztalt: Ksztalt, epsilon: number): ScianaSmukla {
  const lambda = smuklosc(ksztalt, epsilon, 'srodnik');

  return { ...ksztalt, lambda, rho: lambda <= 0.673 ? 1 : Math.min(1, (lambda - 0.22) / lambda ** 2) };
}

function pasSciskany(ksztalt: Ksztalt, epsilon: number): ScianaSmukla {
  const lambda = smuklosc(ksztalt, epsilon, 'pas');

  return { ...ksztalt, lambda, rho: lambda <= 0.748 ? 1 : Math.min(1, (lambda - 0.188) / lambda ** 2) };
}

const ubywa = ({ szerokosc, grubosc, rho }: ScianaSmukla): number => (1 - rho) * szerokosc * grubosc;

export function poleWspolpracujace({ A, h, b, tw, tf, r }: PrzekrojDwuteowy, fy: number): PoleWspolpracujace {
  const epsilon = Math.sqrt(235 / fy);
  const srodnik = srodnikSciskany({ szerokosc: h - 2 * tf - 2 * r, grubosc: tw }, epsilon);
  const pas = pasSciskany({ szerokosc: (b - tw - 2 * r) / 2, grubosc: tf }, epsilon);

  return { srodnik, pas, Aeff: A - ubywa(srodnik) - 4 * ubywa(pas) };
}
