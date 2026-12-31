import { create } from 'zustand';
import type { IdWidoku } from '../scena/kadr.ts';
import { wyboryDokumentu } from '../stan/wybory.ts';

export type Grupa = 'warunki' | 'rozpietosc' | 'strop' | 'uzytkowe' | 'profil' | 'stal';

interface StanStali {
  widok: IdWidoku | null;
  otwarte: Grupa | null;
  zeStropem: boolean;
}

const PIERWSZY: StanStali = { widok: 'start', otwarte: null, zeStropem: true };

export const useStal = create<StanStali>(() => PIERWSZY);

wyboryDokumentu.wraca(useStal, ({ otwarte }) => ({ otwarte }));


export const stanStali = useStal.getState;

export const ustaw = (zmiana: Partial<StanStali>): void => useStal.setState(zmiana);

export const odNowa = (): void => useStal.setState(({ zeStropem }) => ({ ...PIERWSZY, zeStropem }));
