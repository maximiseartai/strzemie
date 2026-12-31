import type { PrzekrojStalowy } from './przekroj-stalowy.ts';
import type { PrzekrojDwuteowy } from './przekroj.ts';

export type MetodaZwichrzenia = 'walcowane' | 'ogolna';

export type KrzywaZwichrzenia = 'a' | 'b' | 'c' | 'd';

export const IMPERFEKCJA = { a: 0.21, b: 0.34, c: 0.49, d: 0.76 } as const satisfies Record<KrzywaZwichrzenia, number>;

export const LAMBDA_LT0 = 0.4;

export const BETA = 0.75;

const PLASKI_POCZATEK = 0.2;

const krepy = ({ h, b }: Pick<PrzekrojDwuteowy, 'h' | 'b'>): boolean => h / b <= 2;

export const krzywaZwichrzenia = (p: Pick<PrzekrojDwuteowy, 'h' | 'b'>, metoda: MetodaZwichrzenia): KrzywaZwichrzenia =>
  (metoda === 'walcowane' ? (krepy(p) ? 'b' : 'c') : krepy(p) ? 'a' : 'b');

export const krzywaDowolnego = (p: PrzekrojStalowy, metoda: MetodaZwichrzenia): KrzywaZwichrzenia => (p.rodzaj === 'dwuteownik' ? krzywaZwichrzenia(p, metoda) : 'd');

export interface WspolczynnikZwichrzenia {
  lambda: number;
  krzywa: KrzywaZwichrzenia;
  fi: number;
  chi: number;
  kc: number;
  f: number;
  chiMod: number;
}

function wspolnyWzor(lambda: number, alfa: number, poczatek: number, beta: number) {
  const fi = 0.5 * (1 + alfa * (lambda - poczatek) + beta * lambda ** 2);

  return { fi, chi: 1 / (fi + Math.sqrt(fi ** 2 - beta * lambda ** 2)) };
}

export function wspolczynnikZwichrzenia(lambda: number, krzywa: KrzywaZwichrzenia, metoda: MetodaZwichrzenia, kc: number): WspolczynnikZwichrzenia {
  const alfa = IMPERFEKCJA[krzywa];

  if (metoda === 'ogolna') {
    const { fi, chi } = wspolnyWzor(lambda, alfa, PLASKI_POCZATEK, 1);
    const najwyzejJeden = lambda <= PLASKI_POCZATEK ? 1 : Math.min(1, chi);

    return { lambda, krzywa, fi, chi: najwyzejJeden, kc: 1, f: 1, chiMod: najwyzejJeden };
  }

  const { fi, chi: zWzoru } = wspolnyWzor(lambda, alfa, LAMBDA_LT0, BETA);
  const chi = lambda <= LAMBDA_LT0 ? 1 : Math.min(1, 1 / lambda ** 2, zWzoru);
  const f = Math.min(1, 1 - 0.5 * (1 - kc) * (1 - 2 * (lambda - 0.8) ** 2));

  return { lambda, krzywa, fi, chi, kc, f, chiMod: Math.min(1, chi / f) };
}

export const NAJMNIEJ_CM = 0.4;

export function rownowaznyMoment(naKoncach: readonly [number, number], wSrodku: number): number {
  const [a, b] = naKoncach;
  const [wiekszy, mniejszy] = Math.abs(a) >= Math.abs(b) ? [a, b] : [b, a];
  const psi = wiekszy === 0 ? 1 : mniejszy / wiekszy;

  if (Math.abs(wSrodku) <= Math.abs(wiekszy)) {
    const alfaS = wSrodku / wiekszy;

    if (alfaS >= 0) return Math.max(NAJMNIEJ_CM, 0.2 + 0.8 * alfaS);

    return Math.max(NAJMNIEJ_CM, 0.1 * (psi >= 0 ? 1 : 1 - psi) - 0.8 * alfaS);
  }

  const alfaH = wiekszy / wSrodku;

  return 0.95 + 0.05 * alfaH * (alfaH < 0 && psi < 0 ? 1 + 2 * psi : 1);
}

export function momentKrytycznyZeWzoru(
  { Iz, It, Iw }: Pick<PrzekrojDwuteowy, 'Iz' | 'It' | 'Iw'>, L: number, { E, G }: { E: number; G: number }, { C1, C2, zg }: { C1: number; C2: number; zg: number },
): number {
  const euler = (Math.PI ** 2 * E * Iz) / L ** 2;

  return C1 * euler * (Math.sqrt(Iw / Iz + (G * It) / euler + (C2 * zg) ** 2) - C2 * zg);
}
