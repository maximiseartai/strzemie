import { useEffect } from 'react';
import { BEZ_POPRAWEK, liczySieWTle, odRazu, zapamietajPoprawki, type PoprawkiRamy, type ZrodloPoprawek } from '@strzemie/edycja/rama-po-rysach';
import type { Uklad } from '@strzemie/uklady';
import { kolejkaWatku } from '../stan/kolejka-watku.ts';
import { ramaPoliczona, useRamaWTle } from '../stan/rama-w-tle.ts';
import { useUklad } from '../stan/uklad.ts';
import Pracownik from './poprawki.worker.ts?worker&inline';

interface PytanieOPoprawki {
  readonly u: Uklad;
  readonly sesja: number;
}

export interface UmowaPoprawek {
  readonly pytanie: PytanieOPoprawki;
  readonly odpowiedz: PoprawkiRamy;
}

let ostatnie: (PytanieOPoprawki & { readonly poprawki: PoprawkiRamy }) | null = null;

const liczenie = kolejkaWatku<UmowaPoprawek>(() => new Pracownik(), {
  toSamo: (a, b) => a.u === b.u,
  zapamietaj: ({ u, sesja }, { wynik }) => {
    zapamietajPoprawki(u, wynik);
    ostatnie = { u, sesja, poprawki: wynik };
    ramaPoliczona();
  },
});

const teSamePrety = (a: Uklad, b: Uklad): boolean => a.prety.length === b.prety.length && a.prety.every((p, k) => p.id === b.prety[k]?.id);

export const naEkranie: ZrodloPoprawek = (u) => {
  if (!liczySieWTle(u)) return odRazu(u);
  const poprzednie = ostatnie?.sesja === useUklad.getState().sesja && teSamePrety(ostatnie.u, u) ? ostatnie : null;

  return poprzednie ? { poprawki: poprzednie.poprawki, stan: 'poprzednie' } : { poprawki: BEZ_POPRAWEK, stan: 'brak' };
};

export function doliczPoprawki(u: Uklad): (() => void) | undefined {
  if (!liczySieWTle(u)) return undefined;
  const kto = Symbol('poprawki ramy');

  liczenie.zapytaj(kto, { u, sesja: useUklad.getState().sesja }, ({ stan }) => {
    if (stan !== 'nieudane') return;
    zapamietajPoprawki(u, BEZ_POPRAWEK);
    ramaPoliczona();
  });

  return () => liczenie.odwolaj(kto);
}

export function useCzekaNaPoprawki(u: Uklad, potrzebne = true): boolean {
  useRamaWTle((s) => s.policzonych);
  const czeka = potrzebne && liczySieWTle(u);

  useEffect(() => (czeka ? doliczPoprawki(u) : undefined), [czeka, u]);

  return czeka;
}
