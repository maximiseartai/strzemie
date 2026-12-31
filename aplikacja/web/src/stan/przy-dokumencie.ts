import { create } from './magazyn.ts';

export interface PrzyDokumencie<D extends object, T> {
  readonly dopisz: (dokument: D, co: T) => void;
  readonly useDopisane: (dokument: D) => T | null;
}

export function przyDokumencie<D extends object, T>(): PrzyDokumencie<D, T> {
  const dopisane = new WeakMap<D, T>();
  const useNumer = create<{ readonly numer: number }>(() => ({ numer: 0 }));

  return {
    dopisz: (dokument, co) => {
      dopisane.set(dokument, co);
      useNumer.setState(({ numer }) => ({ numer: numer + 1 }));
    },
    useDopisane: (dokument) => {
      useNumer();

      return dopisane.get(dokument) ?? null;
    },
  };
}
