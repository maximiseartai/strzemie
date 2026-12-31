import { stropBelki } from '@strzemie/edycja/belka-stalowa';
import { obrysProfilu, przekrojProfilu } from '@strzemie/edycja/profil-stalowy';
import type { BelkaStalowaUkladu, Uklad } from '@strzemie/uklady';
import { ksztaltBelki, type KsztaltBelki } from './ksztalt.ts';

export interface ObrazBelki {
  ksztalt: KsztaltBelki;
  profil: readonly (readonly [number, number])[];
  stezenia: readonly number[] | 'plyta';
  polowaRozstawu: number | null;
  gruboscStropu: number | null;
}

export const STROP_BEZ_WARSTW = 0.15;

export const PODPORA = { dlugosc: 0.2, wysokosc: 0.25 } as const;

export function obrazBelki(u: Uklad, b: BelkaStalowaUkladu, zeStropem: boolean, wReku = false): ObrazBelki {
  const strop = zeStropem ? stropBelki(u) : null;
  const grubosc = strop?.warstwy.reduce((suma, w) => suma + ('grubosc' in w ? w.grubosc : 0), 0) ?? 0;
  const { ktoTrzyma } = b.belka;

  return {
    ksztalt: ksztaltBelki(b, wReku), profil: obrysProfilu(przekrojProfilu(b.belka.przekroj.nazwa))!, stezenia: ktoTrzyma.rodzaj === 'belki' ? ktoTrzyma.gdzieM : ktoTrzyma.rodzaj === 'plyta' ? 'plyta' : [],
    polowaRozstawu: strop && strop.rozklad.szerokosc / 2, gruboscStropu: grubosc > 0 ? grubosc / 1000 : null,
  };
}
