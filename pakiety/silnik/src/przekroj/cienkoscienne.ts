import type { Klocek, KsztaltKlocka } from './klocki.ts';

export type WzorCienkoscienny =
  | { rodzaj: 'zamkniety'; poleMm2: number; najcienszaMm: number; JMm4: number; scianki: ScianaZamknieta[] }
  | { rodzaj: 'otwarty'; najgrubszaMm: number; JMm4: number; scianki: ScianaOtwarta[] };

export interface ScianaZamknieta {
  nazwa: 'pionowe' | 'poziome' | 'obwód';
  gruboscMm: number;
  dlugoscMm: number;
}

export interface ScianaOtwarta {
  numer: number;
  dlugoscMm: number;
  gruboscMm: number;
}

const SMUKLA_SCIANKA = 4;

const wSrodku = (a: Klocek, b: Klocek): boolean => Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6 && a.obrot === 0 && b.obrot === 0;

const NM_NA_NMM = 1e6;

type Prostokat = Extract<KsztaltKlocka, { rodzaj: 'prostokat' }>;

function skrzynka(zewnetrzny: Prostokat, otwor: Prostokat): WzorCienkoscienny | null {
  const [pionowe, poziome] = [(zewnetrzny.b - otwor.b) / 2, (zewnetrzny.h - otwor.h) / 2];

  if (pionowe <= 0 || poziome <= 0) return null;

  const [szer, wys] = [zewnetrzny.b - pionowe, zewnetrzny.h - poziome];
  const poleMm2 = szer * wys;

  return {
    rodzaj: 'zamkniety', poleMm2, najcienszaMm: Math.min(pionowe, poziome), JMm4: (4 * poleMm2 ** 2) / (2 * (szer / poziome + wys / pionowe)),
    scianki: [{ nazwa: 'pionowe', gruboscMm: pionowe, dlugoscMm: wys }, { nazwa: 'poziome', gruboscMm: poziome, dlugoscMm: szer }],
  };
}

function rura(zewnetrzna: number, wewnetrzna: number): WzorCienkoscienny | null {
  const g = (zewnetrzna - wewnetrzna) / 2;
  const srednia = (zewnetrzna + wewnetrzna) / 2;
  const poleMm2 = (Math.PI * srednia ** 2) / 4;

  return g > 0 ? { rodzaj: 'zamkniety', poleMm2, najcienszaMm: g, JMm4: (4 * poleMm2 ** 2 * g) / (Math.PI * srednia), scianki: [{ nazwa: 'obwód', gruboscMm: g, dlugoscMm: Math.PI * srednia }] } : null;
}

export function wzorCienkoscienny(klocki: readonly Klocek[]): WzorCienkoscienny | null {
  const pelne = klocki.filter((k) => !k.odjety);
  const wyciete = klocki.filter((k) => k.odjety);
  const [calosc, otwor] = [pelne[0], wyciete[0]];

  if (calosc && otwor && pelne.length === 1 && wyciete.length === 1 && wSrodku(calosc, otwor)) {
    if (calosc.ksztalt.rodzaj === 'prostokat' && otwor.ksztalt.rodzaj === 'prostokat') return skrzynka(calosc.ksztalt, otwor.ksztalt);

    return calosc.ksztalt.rodzaj === 'kolo' && otwor.ksztalt.rodzaj === 'kolo' ? rura(calosc.ksztalt.d, otwor.ksztalt.d) : null;
  }

  if (wyciete.length > 0 || pelne.length < 2) return null;

  const scianki = pelne.flatMap(({ ksztalt }, i): ScianaOtwarta[] => (ksztalt.rodzaj === 'prostokat' ? [{ numer: i + 1, dlugoscMm: Math.max(ksztalt.b, ksztalt.h), gruboscMm: Math.min(ksztalt.b, ksztalt.h) }] : []));

  if (scianki.length !== pelne.length || scianki.some((s) => s.dlugoscMm < SMUKLA_SCIANKA * s.gruboscMm)) return null;

  return { rodzaj: 'otwarty', najgrubszaMm: Math.max(...scianki.map((s) => s.gruboscMm)), JMm4: scianki.reduce((suma, s) => suma + (s.dlugoscMm * s.gruboscMm ** 3) / 3, 0), scianki };
}

export const najwiekszeCienkoscienneMPa = (w: WzorCienkoscienny, MsKNm: number): number => (Math.abs(MsKNm) * NM_NA_NMM * (w.rodzaj === 'zamkniety' ? 1 / (2 * w.poleMm2 * w.najcienszaMm) : w.najgrubszaMm / w.JMm4));

export const wSciancePodMomentemMPa = (poleMm2: number, gruboscMm: number, MsKNm: number): number => (Math.abs(MsKNm) * NM_NA_NMM) / (2 * poleMm2 * gruboscMm);
