import { useEffect } from 'react';
import { BEZ_POPRAWEK, jedziePojazd, liczySieWTle, odRazu, zapamietajPoprawki, zapamietajPorazke, type PoprawkiRamy, type ZrodloPoprawek } from '@strzemie/edycja/rama-po-rysach';
import type { Uklad } from '@strzemie/uklady';
import { kolejkaWatku } from '../stan/kolejka-watku.ts';
import { poPorazce } from '../stan/porazka.ts';
import { ramaPoliczona, useRamaWTle } from '../stan/rama-w-tle.ts';
import { useUklad } from '../stan/uklad.ts';
import type { PowodPorazki } from '../stan/wykonawcy.ts';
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

const pokazane = (pytanie: PytanieOPoprawki, poprawki: PoprawkiRamy): void => {
  ostatnie = poprawki.naPretach.size > 0 ? { ...pytanie, poprawki } : null;
};

const liczenie = kolejkaWatku<UmowaPoprawek>(() => new Pracownik(), {
  toSamo: (a, b) => a.u === b.u,
  zapamietaj: (pytanie, { wynik }) => {
    zapamietajPoprawki(pytanie.u, wynik);
    pokazane(pytanie, wynik);
    ramaPoliczona();
  },
});

const teSamePrety = (a: Uklad, b: Uklad): boolean => a.prety.length === b.prety.length && a.prety.every((p, k) => p.id === b.prety[k]?.id);

export const naEkranie: ZrodloPoprawek = (u) => {
  const { sesja } = useUklad.getState();

  if (!liczySieWTle(u)) {
    const gotowe = odRazu(u);
    pokazane({ u, sesja }, gotowe.poprawki);

    return gotowe;
  }

  const poprzednie = ostatnie?.sesja === sesja && teSamePrety(ostatnie.u, u) ? ostatnie : null;

  return poprzednie ? { poprawki: poprzednie.poprawki, stan: 'poprzednie' } : { poprawki: BEZ_POPRAWEK, stan: 'brak' };
};

const powodyPorazek = new WeakMap<Uklad, PowodPorazki>();

export function coPoPorazce(u: Uklad): string | null {
  const powod = powodyPorazek.get(u);

  return powod === undefined ? null : poPorazce(powod, 'Każda zmiana ramy liczy ją od nowa.', `Zmniejsz liczbę prętów albo ${jedziePojazd(u) ? 'wyłącz przejazd pojazdu' : 'obciążeń'}.`);
}

export function doliczPoprawki(u: Uklad): (() => void) | undefined {
  if (!liczySieWTle(u)) return undefined;
  const kto = Symbol('poprawki ramy');

  liczenie.zapytaj(kto, { u, sesja: useUklad.getState().sesja }, (odpowiedz) => {
    if (odpowiedz.stan !== 'nieudane') return;
    powodyPorazek.set(u, odpowiedz.powod);
    zapamietajPorazke(u);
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
