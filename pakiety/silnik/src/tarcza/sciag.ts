import { Liczba, podstaw, wpisz } from '../liczba.ts';
import type { Model, Sekcja } from '../model.ts';
import { fyd, polePretow, type Strona } from '../sgn/wspolne.ts';
import type { NosnoscZginania } from '../sgn/zginanie.ts';
import { zeSladu } from '../sgn/zrodla.ts';
import type { Krok } from '../wyniki.ts';
import { krokProporcji } from './kroki.ts';
import type { PracaTarcz, Tarcza } from './tarcze.ts';

export interface MiejsceSciagu {
  readonly model: Model;
  readonly tarcze: PracaTarcz | null;
  readonly sekcja: Sekcja;
  readonly i: number;
  readonly strona: Strona;
}

type Sciag = MiejsceSciagu & { readonly tarcza: Tarcza; readonly z: number; readonly As: number };

const momentSciagu = ({ model, z, As }: Sciag): number => (As * fyd(model) * z) / 1e6;

export function sciagWMiejscu(miejsce: MiejsceSciagu): Sciag | null {
  const { model, tarcze, sekcja, i, strona } = miejsce;
  const tarcza = tarcze?.wStacji(i);

  return tarcze && tarcza ? { ...miejsce, tarcza, z: tarcze.ramie(i, strona), As: polePretow(model, sekcja, strona) } : null;
}

export function nosnoscSciagu(miejsce: MiejsceSciagu, przekroju: NosnoscZginania): NosnoscZginania {
  const sciag = sciagWMiejscu(miejsce);
  const MRd = sciag ? momentSciagu(sciag) : Infinity;

  return sciag && MRd < przekroju.MRd ? { ...przekroju, MRd, z: sciag.z } : przekroju;
}

export function opiszNosnoscSciagu(miejsce: MiejsceSciagu, przekroju: NosnoscZginania, slad: Krok[]): boolean {
  const sciag = sciagWMiejscu(miejsce);

  if (!sciag || momentSciagu(sciag) >= przekroju.MRd) return false;
  const { model, tarcza, As, strona, i, tarcze } = sciag;
  const { prety } = Liczba.dane(model.projekt).zbrojenie;
  const ramie = tarcze?.krokRamienia(i, strona);

  if (!ramie) return false;
  fyd(model, slad);

  const pole: Krok = {
    symbol: 'A_{s1}', punkt: '6.5.3(1)', jednostka: 'mm²', wynik: As, opis: `Pręty ściągu, czyli ${strona === 'dol' ? 'dolne' : 'górne'}. Bocznych się tu nie liczy, bo leżą bliżej środka wysokości i tworzą siatkę.`,
    wzor: String.raw`A_{s1}`, ...podstaw`${wpisz(Liczba.zRachunku('Pole prętów ściągu', As, 'mm²', prety.flatMap((g, k) => (model.projekt.zbrojenie.prety[k]?.polozenie === strona ? [g.liczba, g.srednica] : []))), 0)}`,
  };

  slad.push(krokProporcji(model, tarcza), pole, ramie, {
    symbol: 'M_{Rd}', punkt: '6.5.3(1)', jednostka: 'kNm', wynik: momentSciagu(sciag), opis: 'Tyle momentu przeniesie ściąg, gdy jego pręty zaczną płynąć.',
    wzor: String.raw`M_{Rd} = A_{s1} \cdot f_{yd} \cdot z_t`, ...podstaw`${wpisz(Liczba.zKroku(pole), 0)} \cdot ${wpisz(zeSladu(slad, 'f_{yd}'))} \cdot ${wpisz(Liczba.zKroku(ramie))} \cdot 10^{-6}`,
  });

  return true;
}
