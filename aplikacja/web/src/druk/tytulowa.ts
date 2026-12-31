import { useMemo } from 'react';
import { z } from 'zod';
import { create } from 'zustand';
import { odczytajJson } from '@strzemie/silnik/granica';

const zPamieci = z.object({ autor: z.string(), grupa: z.string(), prowadzacy: z.string(), tematy: z.array(z.tuple([z.string(), z.string()])) });

type Pamietane = z.infer<typeof zPamieci>;

export interface DaneTytulowe {
  readonly temat: string;
  readonly autor: string;
  readonly grupa: string;
  readonly prowadzacy: string;
}

export type PoleTytulowe = keyof DaneTytulowe;

const KLUCZ = 'strzemie-strona-tytulowa';

const PUSTE: Pamietane = { autor: '', grupa: '', prowadzacy: '', tematy: [] };

const NAJWIECEJ_TEMATOW = 50;

export function pamietane(): Pamietane {
  try {
    const odczytane = odczytajJson(zPamieci, globalThis.localStorage.getItem(KLUCZ) ?? '');

    return odczytane.ok ? odczytane.dane : PUSTE;
  } catch {
    return PUSTE;
  }
}

function zapamietaj(dane: Pamietane): void {
  try {
    globalThis.localStorage.setItem(KLUCZ, JSON.stringify(dane));
  } catch {
    return;
  }
}

interface StanTytulowej extends Pamietane {
  readonly data: string | null;
}

const usePamietane = create<StanTytulowej>(() => ({ ...pamietane(), data: null }));

export function zTematem(tematy: Pamietane['tematy'], projekt: string, temat: string): Pamietane['tematy'] {
  const inne = tematy.filter(([nazwa]) => nazwa !== projekt);

  const ten: Pamietane['tematy'] = temat === '' ? [] : [[projekt, temat]];

  return [...ten, ...inne].slice(0, NAJWIECEJ_TEMATOW);
}

export function ustawPole(projekt: string, pole: PoleTytulowe, wartosc: string): void {
  const { data: _, ...stare } = usePamietane.getState();
  const nowe = pole === 'temat' ? { ...stare, tematy: zTematem(stare.tematy, projekt, wartosc) } : { ...stare, [pole]: wartosc };
  usePamietane.setState(nowe);
  zapamietaj(nowe);
}

export const ustawDate = (data: string): void => usePamietane.setState({ data });

export interface TytulowaProjektu {
  readonly dane: DaneTytulowe;
  readonly data: string;
}

export function useTytulowa(projekt: string, dzisiaj: string): TytulowaProjektu {
  const { autor, grupa, prowadzacy, tematy, data } = usePamietane();

  const temat = tematy.find(([nazwa]) => nazwa === projekt)?.[1] ?? '';
  const dane = useMemo(() => ({ temat, autor, grupa, prowadzacy }), [temat, autor, grupa, prowadzacy]);

  return { dane, data: data ?? dzisiaj };
}

const PODPISY = [['autor', 'Autor'], ['grupa', 'Grupa'], ['prowadzacy', 'Prowadzący']] as const satisfies readonly (readonly [PoleTytulowe, string])[];

export const jestTytulowa = ({ temat, autor, grupa, prowadzacy }: DaneTytulowe): boolean => [temat, autor, grupa, prowadzacy].some((v) => v.trim() !== '');

export function wierszeTytulowej(dane: DaneTytulowe, data: string): (readonly [podpis: string, wartosc: string])[] {
  return [...PODPISY.map(([pole, podpis]) => [podpis, dane[pole].trim()] as const), ['Data', data.trim()] as const].filter(([, wartosc]) => wartosc !== '');
}
