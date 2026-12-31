import { useEffect, useMemo, useState } from 'react';
import { create } from 'zustand';
import { czesciPytan, mozliweElementy, wybierzElementy, type Broniony, type Pytanie } from '@strzemie/obrona';
import type { Uklad } from '@strzemie/uklady';
import { kolejna, NIEZACZETA, zadane, type Rozmowa } from './rozmowa.ts';

interface StanObrony {
  readonly sesja: number;
  readonly wybrane: Partial<Broniony>;
  readonly rozmowa: Rozmowa;
}

export const useObrona = create<StanObrony>(() => ({ sesja: -1, wybrane: {}, rozmowa: NIEZACZETA }));

export const zmienRozmowe = (zmiana: (r: Rozmowa) => Rozmowa): void => useObrona.setState((s) => ({ rozmowa: zmiana(s.rozmowa) }));

export const wybierzElement = (rodzaj: keyof Broniony, id: string): void => useObrona.setState((s) => ({ wybrane: { ...s.wybrane, [rodzaj]: id }, rozmowa: NIEZACZETA }));

const RODZAJE = ['rygiel', 'slup', 'stopa'] as const satisfies readonly (keyof Broniony)[];

export type Mozliwe = ReturnType<typeof mozliweElementy>;

export function bronione(u: Uklad, mozliwe: Mozliwe, wybrane: Partial<Broniony>): Broniony {
  const domyslne = wybierzElementy(u);
  const jeden = (rodzaj: keyof Broniony): string | null => mozliwe[rodzaj].find((q) => q.id === wybrane[rodzaj])?.id ?? domyslne[rodzaj];
  const [rygiel, slup, stopa] = RODZAJE.map(jeden);

  return { rygiel: rygiel ?? null, slup: slup ?? null, stopa: stopa ?? null };
}

interface Ulozone {
  readonly u: Uklad;
  readonly o: Broniony;
  readonly pytania: readonly Pytanie[];
}

let ostatnie: Ulozone | null = null;

const teSame = (a: Broniony, b: Broniony): boolean => RODZAJE.every((r) => a[r] === b[r]);

const pasuje = (q: Ulozone | null, u: Uklad, o: Broniony): q is Ulozone => q !== null && q.u === u && teSame(q.o, o);

function ulozPoKawalku(u: Uklad, o: Broniony, gotowe: (pytania: readonly Pytanie[]) => void): () => void {
  const czesci = czesciPytan(u, o);
  const pytania: Pytanie[] = [];
  let nr = 0;

  const nastepny = (): void => {
    const czesc = czesci[nr];
    nr += 1;

    if (!czesc) {
      gotowe(pytania);

      return;
    }

    pytania.push(...czesc());
    czeka = window.setTimeout(nastepny);
  };

  let czeka = window.setTimeout(nastepny);

  return () => window.clearTimeout(czeka);
}

interface PytaniaORame {
  readonly mozliwe: Mozliwe;
  readonly o: Broniony;
  readonly pytania: readonly Pytanie[] | null;
}

export function usePytania(u: Uklad, sesja: number): PytaniaORame {
  const wybrane = useObrona((s) => (s.sesja === sesja ? s.wybrane : null));
  const mozliwe = useMemo(() => mozliweElementy(u), [u]);
  const o = useMemo(() => bronione(u, mozliwe, wybrane ?? {}), [u, mozliwe, wybrane]);
  const [ulozone, ustaw] = useState(ostatnie);

  useEffect(() => {
    if (useObrona.getState().sesja !== sesja) useObrona.setState({ sesja, wybrane: {}, rozmowa: NIEZACZETA });

    const przyjmij = (pytania: readonly Pytanie[]): void => {
      ostatnie = { u, o, pytania };
      zmienRozmowe((r) => (pytania.length > 0 && zadane(r, pytania).length === 0 ? kolejna(r, pytania) : r));
      ustaw(ostatnie);
    };

    if (pasuje(ostatnie, u, o)) {
      przyjmij(ostatnie.pytania);

      return;
    }

    return ulozPoKawalku(u, o, przyjmij);
  }, [u, o, sesja]);

  return { mozliwe, o, pytania: pasuje(ulozone, u, o) ? ulozone.pytania : null };
}
