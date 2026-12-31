import { jestKratownica } from '@strzemie/edycja/uklad';
import type { Uklad } from '@strzemie/uklady';

import type { Kamera } from '../kamera/rzut.ts';
import { poleTekstu } from '../ui/etykiety.ts';
import { nazwyWezlow, type NazwaWezla } from './nazwy.ts';
import { kadruj, rozmiesc, type Rozmieszczenie } from './rozmieszczenie.ts';
import { obwiedniaPretow, wykresPretow, type WykresNaPrecie } from './wykres.ts';
import type { Obliczona, Wielkosc } from './wynik.ts';

const RZEDNA = { duza: 60, mala: 40, naWaskim: 30, kratownicy: 14 } as const;

const SZEROKI_WYKRES_OD_PX = 544;

const najwiekszaRzedna = (u: Uklad, id: Wielkosc): number => (jestKratownica(u) ? RZEDNA.kratownicy : id === 'M' ? RZEDNA.duza : RZEDNA.mala);

const konceNajwiekszego = (u: Uklad, id: string): ReadonlySet<string> => new Set(u.prety.flatMap((p) => (p.id === id ? [p.od, p.do] : [])));

function zLiczbamiNaRysunku(wykres: WykresNaPrecie, szer: number): WykresNaPrecie {
  return {
    ...wykres, podpisy: wykres.podpisy.map((p) => {
      const { x0, x1 } = poleTekstu(p);

      return { ...p, x: p.x + Math.max(-x0, 0) - Math.max(x1 - szer, 0) };
    }),
  };
}

export interface UlozonyWykres {
  readonly k: Kamera;
  readonly r: Rozmieszczenie;
  readonly rzedna: number;
  readonly linie: readonly WykresNaPrecie[];
  readonly nazwy: readonly NazwaWezla[];
}

interface CoUlozyc {
  readonly u: Uklad;
  readonly w: Obliczona;
  readonly id: Wielkosc;
  readonly pole: { readonly szer: number; readonly wys: number };
  readonly strona: Pick<Kamera, 'az' | 'el'>;
  readonly podpisyNaWaskim?: 'najwieksza' | 'wszystkie';
}

export function ulozWykres({ u, w, id, pole, strona, podpisyNaWaskim = 'wszystkie' }: CoUlozyc): UlozonyWykres {
  const waski = pole.szer < SZEROKI_WYKRES_OD_PX;
  const bezObciazen: Uklad = { ...u, obciazenia: [] };
  const rzedna = Math.min(najwiekszaRzedna(u, id), waski ? RZEDNA.naWaskim : RZEDNA.duza);
  const k = kadruj(bezObciazen, pole, strona, { waski: true, nalozone: rzedna + 24, zWymiarami: false });
  const r = rozmiesc(bezObciazen, k, false);
  const linie = (w.obwiednia ? obwiedniaPretow(u, w, w.obwiednia, k, id, rzedna) : wykresPretow(u, w, k, id, rzedna, waski ? podpisyNaWaskim : 'wszystkie')).map((q) => zLiczbamiNaRysunku(q, pole.szer));

  return { k, r, rzedna, linie, nazwy: nazwyWezlow(bezObciazen, k, { ...r, podpisy: [] }, konceNajwiekszego(u, w.naj[id].pret), linie.flatMap((q) => q.podpisy.map(poleTekstu))) };
}
