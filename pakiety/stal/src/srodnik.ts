import { stosunek } from '@strzemie/silnik/wspolne';
import { GAMMA_M1 } from './gatunki.ts';
import { ETA_SCINANIA, wysokoscSrodnika } from './nosnosc.ts';
import type { PrzekrojStalowy } from './przekroj-stalowy.ts';

export interface WyboczenieSrodnika {
  lambda: number;
  chi: number;
  VbRdN: number;
  smuklosc: number;
  granica: number;
  wysokosc: number;
  grubosc: number;
  ile: number;
  samePasy: number;
}

const ZEBRA_TYLKO_NA_PODPORACH = 86.4;

interface Srodniki {
  wysokosc: number;
  grubosc: number;
  ile: number;
  samePasy: number;
}

function srodniki(p: PrzekrojStalowy): Srodniki | null {
  switch (p.rodzaj) {
    case 'dwuteownik':
    case 'ceownik': return { wysokosc: wysokoscSrodnika(p), grubosc: p.tw, ile: 1, samePasy: p.b * p.tf * (p.h - p.tf) };
    case 'ruraProstokatna': return { wysokosc: p.h - 3 * p.t, grubosc: p.t, ile: 2, samePasy: p.b * p.t * (p.h - p.t) };
    case 'ruraOkragla':
    case 'katownik':
    case 'pelny':
    case 'podany': return null;
    default: return p satisfies never;
  }
}

export function wyboczenieSrodnika(p: PrzekrojStalowy, fy: number): WyboczenieSrodnika | null {
  const s = srodniki(p);

  if (!s) return null;
  const epsilon = Math.sqrt(235 / fy);
  const lambda = s.wysokosc / (ZEBRA_TYLKO_NA_PODPORACH * s.grubosc * epsilon);
  const chi = lambda < 0.83 / ETA_SCINANIA ? ETA_SCINANIA : 0.83 / lambda;

  return { lambda, chi, VbRdN: (chi * s.ile * (fy / Math.sqrt(3)) * s.wysokosc * s.grubosc) / GAMMA_M1, smuklosc: s.wysokosc / s.grubosc, granica: (72 * epsilon) / ETA_SCINANIA, wysokosc: s.wysokosc, grubosc: s.grubosc, ile: s.ile, samePasy: s.samePasy };
}

export function zeSmuklymSrodnikiem(p: PrzekrojStalowy, fy: number, { V, M }: { V: number; M: number }): number {
  const w = wyboczenieSrodnika(p, fy);

  if (!w) return 0;
  const [MplRd, MfRd] = [p.WplY * fy, w.samePasy * fy];
  const [eta1, eta3] = [stosunek(M, MplRd), stosunek(V, w.VbRdN)];

  return eta3 <= 0.5 || M <= MfRd ? Math.max(eta3, eta1) : Math.max(eta3, eta1 + (1 - MfRd / MplRd) * (2 * eta3 - 1) ** 2);
}
