import { GAMMA_M0 } from './gatunki.ts';
import type { Klasa } from './klasa.ts';
import type { PrzekrojDwuteowy } from './przekroj.ts';

export const ETA_SCINANIA = 1.2;

export const wskaznikKlasy = ({ WplY, WelY }: PrzekrojDwuteowy, klasa: Exclude<Klasa, 4>): number => (klasa === 3 ? WelY : WplY);

export const wysokoscSrodnika = ({ h, tf }: Pick<PrzekrojDwuteowy, 'h' | 'tf'>): number => h - 2 * tf;

export function poleScinania(p: PrzekrojDwuteowy): number {
  const { A, b, tf, tw, r } = p;

  return Math.max(A - 2 * b * tf + (tw + 2 * r) * tf, ETA_SCINANIA * wysokoscSrodnika(p) * tw);
}

export const nosnoscScinaniaN = (p: PrzekrojDwuteowy, fy: number): number => (poleScinania(p) * (fy / Math.sqrt(3))) / GAMMA_M0;

export const nosnoscZginaniaNmm = (W: number, fy: number): number => (W * fy) / GAMMA_M0;

export interface SmukloscSrodnika {
  jest: number;
  granica: number;
}

export const smukloscSrodnikaPrzyScinaniu = (p: PrzekrojDwuteowy, epsilon: number): SmukloscSrodnika =>
  ({ jest: wysokoscSrodnika(p) / p.tw, granica: (72 * epsilon) / ETA_SCINANIA });

export const redukcjaOdScinania = (VEd: number, VplRd: number): number => (VEd <= 0.5 * VplRd ? 0 : Math.min(1, (2 * VEd / VplRd - 1) ** 2));

export function nosnoscZeScinaniemNmm(p: PrzekrojDwuteowy, W: number, fy: number, VEd: number): number {
  const rho = redukcjaOdScinania(VEd, nosnoscScinaniaN(p, fy));
  const poleSrodnika = wysokoscSrodnika(p) * p.tw;

  return Math.min(nosnoscZginaniaNmm(W, fy), nosnoscZginaniaNmm(p.WplY - (rho * poleSrodnika ** 2) / (4 * p.tw), fy));
}
