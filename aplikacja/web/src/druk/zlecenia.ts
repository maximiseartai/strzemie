import { useLayoutEffect, type RefObject } from 'react';
import { create } from 'zustand';
import { powiadom } from '../api/powiadomienia.tsx';

export type Wyjscie = 'druk' | 'pdf';

export interface Podglad {
  readonly wersja: object;
  readonly gotowy: boolean;
  readonly kartki: RefObject<Element | null>;
}

interface Zlecenie {
  readonly wyjscie: Wyjscie;
  readonly wersja: object;
  readonly wykonaj: (kartki: Element) => Promise<void> | null;
}

interface StanDruku {
  readonly podglad: Podglad | null;
  readonly czekaja: readonly Zlecenie[];
  readonly wToku: Wyjscie | null;
}

const useDruk = create<StanDruku>(() => ({ podglad: null, czekaja: [], wToku: null }));

const NIE_POWSTALO: Record<Wyjscie, string> = { druk: 'Nic nie wydrukowano', pdf: 'Plik PDF nie powstał' };

const ZMIENIONE = 'Kartki zmieniły się, zanim były gotowe. Kliknij jeszcze raz.';

const ZAMKNIETE = 'Podgląd zamknięto, zanim kartki były gotowe.';

function odwolaj(zlecenia: readonly Zlecenie[], opis: string): void {
  for (const { wyjscie } of zlecenia) powiadom({ tytul: NIE_POWSTALO[wyjscie], opis });
}

function wykonajNastepne(): void {
  const { podglad, czekaja: [zlecenie, ...reszta], wToku } = useDruk.getState();

  if (!zlecenie || !podglad?.gotowy || !podglad.kartki.current || wToku) return;
  useDruk.setState({ czekaja: reszta, wToku: zlecenie.wyjscie });

  const poWszystkim = (): void => {
    useDruk.setState({ wToku: null });
    wykonajNastepne();
  };

  const wDrodze = zlecenie.wykonaj(podglad.kartki.current);

  if (wDrodze) void wDrodze.finally(poWszystkim);
  else poWszystkim();
}

export function zlec(wyjscie: Wyjscie, wykonaj: Zlecenie['wykonaj']): void {
  const { podglad, czekaja } = useDruk.getState();

  if (!podglad || czekaja.some((z) => z.wyjscie === wyjscie)) return;
  useDruk.setState({ czekaja: [...czekaja, { wyjscie, wersja: podglad.wersja, wykonaj }] });
  wykonajNastepne();
}

export const drukuj = (): void => zlec('druk', () => {
  window.print();

  return null;
});

export const jestPodglad = (): boolean => useDruk.getState().podglad !== null;

export const useWToku = (wyjscie: Wyjscie): boolean => useDruk((s) => s.wToku === wyjscie || s.czekaja.some((z) => z.wyjscie === wyjscie));

export function usePodglad({ wersja, gotowy, kartki }: Podglad): void {
  useLayoutEffect(() => {
    const { czekaja } = useDruk.getState();
    useDruk.setState({ podglad: { wersja, gotowy, kartki }, czekaja: czekaja.filter((z) => z.wersja === wersja) });
    odwolaj(czekaja.filter((z) => z.wersja !== wersja), ZMIENIONE);
    const poUlozeniu = setTimeout(wykonajNastepne);

    return () => clearTimeout(poUlozeniu);
  }, [wersja, gotowy, kartki]);

  useLayoutEffect(() => () => {
    const { czekaja } = useDruk.getState();
    useDruk.setState({ podglad: null, czekaja: [] });
    odwolaj(czekaja, ZAMKNIETE);
  }, []);
}
