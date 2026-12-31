import type { Tresc } from '@strzemie/dokumenty';
import type { StoreApi } from 'zustand';

type Przywroc = () => void;

export interface Wybory<D extends object> {
  readonly wraca: <S>(store: Pick<StoreApi<S>, 'getState' | 'setState'>, wybor: (stan: S) => Partial<S>) => void;
  readonly zapamietaj: (dokument: D, gdzie?: string) => void;
  readonly przywroc: (dokument: D, gdzie?: string) => void;
}

export function wyboryPrzy<D extends object>(): Wybory<D> {
  const ekrany = new Set<() => Przywroc>();
  const przyStanie = new WeakMap<D, { readonly gdzie: string; readonly przywroc: readonly Przywroc[] }>();

  return {
    wraca: ({ getState, setState }, wybor) => {
      ekrany.add(() => {
        const byl = wybor(getState());

        return () => setState(byl);
      });
    },
    zapamietaj: (dokument, gdzie = '') => { przyStanie.set(dokument, { gdzie, przywroc: [...ekrany].map((migawka) => migawka()) }); },
    przywroc: (dokument, gdzie = '') => {
      const zapisane = przyStanie.get(dokument);

      if (zapisane?.gdzie === gdzie) zapisane.przywroc.forEach((przywroc) => przywroc());
    },
  };
}

export const wyboryDokumentu = wyboryPrzy<Tresc>();
