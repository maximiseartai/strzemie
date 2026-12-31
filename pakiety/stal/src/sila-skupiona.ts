import { E_MPA, GAMMA_M1 } from './gatunki.ts';

export interface DociskanySrodnik {
  hw: number;
  tw: number;
  bf: number;
  tf: number;
  fy: number;
  docisk: number;
  miejsce: 'przeslo' | { odKonca: number };
}

export interface NosnoscPodSila {
  kF: number;
  Fcr: number;
  m1: number;
  m2: number;
  le: number | null;
  ly: number;
  lambda: number;
  chi: number;
  Leff: number;
  FRdN: number;
}

const SMUKLY_OD = 0.5;

const KF_W_PRZESLE = 6;

function dlugoscCzynna({ tf, docisk }: DociskanySrodnik, { m1, m2, le }: { m1: number; m2: number; le: number | null }): number {
  const wPrzesle = docisk + 2 * tf * (1 + Math.sqrt(m1 + m2));

  if (le === null) return wPrzesle;

  return Math.min(wPrzesle, le + tf * Math.sqrt(m1 / 2 + (le / tf) ** 2 + m2), le + tf * Math.sqrt(m1 + m2));
}

export function nosnoscPodSila(s: DociskanySrodnik): NosnoscPodSila {
  const { hw, tw, bf, tf, fy, docisk, miejsce } = s;
  const przyKoncu = miejsce === 'przeslo' ? null : docisk + miejsce.odKonca;
  const kF = przyKoncu === null ? KF_W_PRZESLE : Math.min(KF_W_PRZESLE, 2 + (6 * przyKoncu) / hw);
  const Fcr = (0.9 * kF * E_MPA * tw ** 3) / hw;
  const m1 = bf / tw;
  const le = przyKoncu === null ? null : Math.min(przyKoncu, (kF * E_MPA * tw ** 2) / (2 * fy * hw));

  const przy = (m2: number) => {
    const ly = dlugoscCzynna(s, { m1, m2, le });

    return { m2, ly, lambda: Math.sqrt((ly * tw * fy) / Fcr) };
  };

  const krepy = przy(0);
  const { m2, ly, lambda } = krepy.lambda > SMUKLY_OD ? przy(0.02 * (hw / tf) ** 2) : krepy;
  const chi = Math.min(1, SMUKLY_OD / lambda);
  const Leff = chi * ly;

  return { kF, Fcr, m1, m2, le, ly, lambda, chi, Leff, FRdN: (fy * Leff * tw) / GAMMA_M1 };
}
