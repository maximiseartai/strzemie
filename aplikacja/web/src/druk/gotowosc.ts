import { useSyncExternalStore } from 'react';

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
