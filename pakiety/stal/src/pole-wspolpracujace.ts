import type { PrzekrojStalowy } from './przekroj-stalowy.ts';

export interface ScianaSmukla {
  szerokosc: number;
  grubosc: number;
  lambda: number;
  rho: number;
}

export interface PoleWspolpracujace {
  srodnik: ScianaSmukla;
  pas: ScianaSmukla;
  srodnikow: number;
  pasow: number;
  Aeff: number;
}

const NAJSMUKLEJSZA_RURA = 90;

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

const zeScianek = (A: number, s: Omit<PoleWspolpracujace, 'Aeff'>): PoleWspolpracujace => ({ ...s, Aeff: A - s.srodnikow * ubywa(s.srodnik) - s.pasow * ubywa(s.pas) });

export function poleWspolpracujace(p: PrzekrojStalowy, fy: number): PoleWspolpracujace {
  const epsilon = Math.sqrt(235 / fy);

  switch (p.rodzaj) {
    case 'dwuteownik': return zeScianek(p.A, { srodnik: srodnikSciskany({ szerokosc: p.h - 2 * p.tf - 2 * p.r, grubosc: p.tw }, epsilon), pas: pasSciskany({ szerokosc: (p.b - p.tw - 2 * p.r) / 2, grubosc: p.tf }, epsilon), srodnikow: 1, pasow: 4 });
    case 'ceownik': return zeScianek(p.A, { srodnik: srodnikSciskany({ szerokosc: p.h - 2 * p.tf - 2 * p.r, grubosc: p.tw }, epsilon), pas: pasSciskany({ szerokosc: p.b - p.tw - p.r, grubosc: p.tf }, epsilon), srodnikow: 1, pasow: 2 });
    case 'ruraProstokatna': return zeScianek(p.A, { srodnik: srodnikSciskany({ szerokosc: p.h - 3 * p.t, grubosc: p.t }, epsilon), pas: srodnikSciskany({ szerokosc: p.b - 3 * p.t, grubosc: p.t }, epsilon), srodnikow: 2, pasow: 2 });
    case 'katownik': return zeScianek(p.A, { srodnik: pasSciskany({ szerokosc: p.h, grubosc: p.t }, epsilon), pas: pasSciskany({ szerokosc: p.b, grubosc: p.t }, epsilon), srodnikow: 1, pasow: 1 });

    case 'ruraOkragla': {
      const doGrubosci = p.h / p.t;
      const sciana = { szerokosc: Math.PI * (p.h - p.t), grubosc: p.t, lambda: doGrubosci, rho: Math.min(1, Math.sqrt((NAJSMUKLEJSZA_RURA * epsilon ** 2) / doGrubosci)) };

      return { srodnik: sciana, pas: { ...sciana, szerokosc: 0, rho: 1 }, srodnikow: 1, pasow: 0, Aeff: p.A * sciana.rho };
    }

    case 'pelny':
    case 'podany': {
      const cala = { szerokosc: 0, grubosc: 1, lambda: 0, rho: 1 };

      return { srodnik: cala, pas: cala, srodnikow: 0, pasow: 0, Aeff: p.A };
    }

    default: return p satisfies never;
  }
}
