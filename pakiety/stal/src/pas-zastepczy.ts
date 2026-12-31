import { odcinkiMiedzyStezeniami, type BelkaStalowa, type OdcinekBelki, type WynikBelki } from './belka.ts';
import { E_MPA } from './gatunki.ts';
import { wysokoscSrodnika } from './nosnosc.ts';
import type { PrzekrojDwuteowy } from './przekroj.ts';

export const SMUKLOSC_GRANICZNA = 0.4;

export const MODYFIKACJA = 1.1;

export const ALFA_KRZYWEJ_C = 0.49;

export const KC_CALEJ_BELKI = 0.94;

export interface PrzekrojPasa {
  I: number;
  A: number;
  i: number;
}

export interface PasZastepczy extends OdcinekBelki {
  przekroj: PrzekrojPasa;
  lambda1: number;
  kc: number;
  lambdaF: number;
  granica: number;
  fi: number;
  chi: number;
  MbRdKNm: number;
}

export function pasZTrzeciaCzesciaSrodnika(p: PrzekrojDwuteowy): PrzekrojPasa {
  const pozaPasami = (2 * wysokoscSrodnika(p)) / 3;
  const [I, A] = [(p.Iz - (pozaPasami * p.tw ** 3) / 12) / 2, (p.A - pozaPasami * p.tw) / 2];

  return { I, A, i: Math.sqrt(I / A) };
}

function wyboczenieKrzywaC(lambda: number): Pick<PasZastepczy, 'fi' | 'chi'> {
  const fi = 0.5 * (1 + ALFA_KRZYWEJ_C * (lambda - 0.2) + lambda ** 2);

  return { fi, chi: lambda <= 0.2 ? 1 : Math.min(1, 1 / (fi + Math.sqrt(fi ** 2 - lambda ** 2))) };
}

export function zwichrzenieUproszczone(belka: BelkaStalowa, { fy, McRdKNm }: Pick<WynikBelki, 'fy' | 'McRdKNm'>): PasZastepczy | null {
  if (belka.ktoTrzyma.rodzaj === 'plyta') return null;
  const przekroj = pasZTrzeciaCzesciaSrodnika(belka.przekroj);
  const lambda1 = Math.PI * Math.sqrt(E_MPA / fy);
  const odcinki = odcinkiMiedzyStezeniami(belka);

  return odcinki.map((o): PasZastepczy => {
    const [a, b] = o.odcinekM;
    const kc = odcinki.length === 1 ? KC_CALEJ_BELKI : Math.min(1, Math.sqrt(o.Cm));
    const lambdaF = (kc * (b - a) * 1000) / (przekroj.i * lambda1);
    const granica = (SMUKLOSC_GRANICZNA * McRdKNm) / o.najwiekszyKNm;
    const { fi, chi } = wyboczenieKrzywaC(lambdaF);

    return { ...o, przekroj, lambda1, kc, lambdaF, granica, fi, chi, MbRdKNm: lambdaF <= granica ? McRdKNm : Math.min(MODYFIKACJA * chi, 1) * McRdKNm };
  }).reduce((a, b) => (b.najwiekszyKNm / b.MbRdKNm > a.najwiekszyKNm / a.MbRdKNm ? b : a));
}
