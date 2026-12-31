import { useLayoutEffect, useSyncExternalStore } from 'react';
import { create } from 'zustand';

type Zlecenie = () => void;

interface StanDruku {
  readonly gotowe: boolean;
  readonly zlecenie: Zlecenie | null;
}

const NIC_NIE_CZEKA: StanDruku = { gotowe: true, zlecenie: null };

const useDruk = create<StanDruku>(() => NIC_NIE_CZEKA);

export function gdyKartkiGotowe(zlecenie: Zlecenie): void {
  if (useDruk.getState().gotowe) zlecenie();
  else useDruk.setState({ zlecenie });
}

export const drukuj = (): void => gdyKartkiGotowe(() => window.print());

export const useCzekaNaKartki = (): boolean => useDruk((s) => s.zlecenie !== null);

export function useGotowosc(gotowe: boolean): void {
  useLayoutEffect(() => {
    const { zlecenie } = useDruk.getState();

    if (!gotowe) {
      useDruk.setState({ gotowe });

      return;
    }

    useDruk.setState(NIC_NIE_CZEKA);

    if (zlecenie) setTimeout(() => gdyKartkiGotowe(zlecenie));
  }, [gotowe]);

  useLayoutEffect(() => () => useDruk.setState(NIC_NIE_CZEKA), []);
}

export const krojeWczytane = (): boolean => document.fonts.status === 'loaded';

const CO_ILE_PYTAC_WEBKITA_MS = 50;

export function sledzKroje(zmiana: () => void): () => void {
  const pytanie = setInterval(zmiana, CO_ILE_PYTAC_WEBKITA_MS);
  document.fonts.addEventListener('loading', zmiana);
  document.fonts.addEventListener('loadingdone', zmiana);

  return () => {
    clearInterval(pytanie);
    document.fonts.removeEventListener('loading', zmiana);
    document.fonts.removeEventListener('loadingdone', zmiana);
  };
}

export const useKrojeWczytane = (): boolean => useSyncExternalStore(sledzKroje, krojeWczytane);
