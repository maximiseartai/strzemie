import { stosunek } from '@strzemie/silnik/wspolne';
import { GAMMA_M1 } from './gatunki.ts';
import { ETA_SCINANIA, wysokoscSrodnika } from './nosnosc.ts';
import type { PrzekrojDwuteowy } from './przekroj.ts';

export interface WyboczenieSrodnika {
  lambda: number;
  chi: number;
  VbRdN: number;
  smuklosc: number;
  granica: number;
}

const ZEBRA_TYLKO_NA_PODPORACH = 86.4;

export function wyboczenieSrodnika(p: PrzekrojDwuteowy, fy: number): WyboczenieSrodnika {
  const epsilon = Math.sqrt(235 / fy);
  const hw = wysokoscSrodnika(p);
  const lambda = hw / (ZEBRA_TYLKO_NA_PODPORACH * p.tw * epsilon);
  const chi = lambda < 0.83 / ETA_SCINANIA ? ETA_SCINANIA : 0.83 / lambda;

  return { lambda, chi, VbRdN: Math.min(chi, ETA_SCINANIA) * ((fy / Math.sqrt(3)) * hw * p.tw) / GAMMA_M1, smuklosc: hw / p.tw, granica: (72 * epsilon) / ETA_SCINANIA };
}

export function zeSmuklymSrodnikiem(p: PrzekrojDwuteowy, fy: number, { V, M }: { V: number; M: number }): number {
  const { VbRdN } = wyboczenieSrodnika(p, fy);
  const [MplRd, MfRd] = [p.WplY * fy, p.b * p.tf * (p.h - p.tf) * fy];
  const [eta1, eta3] = [stosunek(M, MplRd), stosunek(V, VbRdN)];

  return eta3 <= 0.5 || M <= MfRd ? Math.max(eta3, eta1) : Math.max(eta3, eta1 + (1 - MfRd / MplRd) * (2 * eta3 - 1) ** 2);
}
