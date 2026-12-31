import { create } from 'zustand';
import { useProjekt } from '../stan/projekt.ts';
import { przypnijX, useWidok, zaznacz } from '../stan/widok.ts';

export interface OtwartaDroga {
  readonly sprawdzenie: string;
  readonly krok: number;
  readonly wglab: readonly number[];
}

export const useDroga = create<{ readonly otwarta: OtwartaDroga | null }>(() => ({ otwarta: null }));

export function otworzDroge(sprawdzenie: string, krok: number): void {
  useDroga.setState({ otwarta: { sprawdzenie, krok, wglab: [] } });
  useWidok.setState({ lewySchowany: false });
}

export const zejdzNizej = (wiersz: number): void => useDroga.setState(({ otwarta }) => ({ otwarta: otwarta && { ...otwarta, wglab: [...otwarta.wglab, wiersz] } }));

export function zamknijDroge(): void {
  zaznacz(null);
  przypnijX(null);
  useDroga.setState({ otwarta: null });
}

export function wrocWDrodze(): void {
  const { otwarta } = useDroga.getState();
  zaznacz(null);

  if (!otwarta || otwarta.wglab.length === 0) zamknijDroge();
  else useDroga.setState({ otwarta: { ...otwarta, wglab: otwarta.wglab.slice(0, -1) } });
}

useProjekt.subscribe((s, przed) => {
  if (s.sesja !== przed.sesja && useDroga.getState().otwarta) zamknijDroge();
});
