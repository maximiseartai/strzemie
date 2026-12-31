import { create } from 'zustand';
import { MIASTA, usunKlimat, zKlimatem, polozKlimat, type Miasto } from '@strzemie/klimat';
import type { Uklad, UstawieniaKlimatu } from '@strzemie/uklady';
import { useUklad, zmienUklad } from '../stan/uklad.ts';
import { useWidok } from '../stan/widok.ts';
import { zObwiednia } from '@strzemie/edycja/schematy';
import { ustaw, Z_OBWIEDNIA } from '../uklad/stan.ts';

const NA_POCZATEK: UstawieniaKlimatu = { wysokoscNpm: 100, snieg: { strefa: 2, teren: 'normalny' }, wiatr: { strefa: 1, teren: 'II' }, hala: { dlugosc: 48, rozstaw: 6 } };

interface StanKlimatu {
  szkic: UstawieniaKlimatu;
  sesja: number;
  wybrany: string | null;
}

export const useKlimat = create<StanKlimatu>(() => ({ szkic: NA_POCZATEK, sesja: -1, wybrany: null }));

export function otworzKlimat(wybrany: string | null = null): void {
  const { sesja } = useUklad.getState();
  useKlimat.setState((s) => ({ szkic: s.sesja === sesja ? s.szkic : NA_POCZATEK, sesja, wybrany }));
  useWidok.setState({ widok: 'klimat', panel: null });
}

export const zamknijKlimat = (): void => useWidok.setState({ widok: '3d' });

export function useUstawienia(u: Uklad): UstawieniaKlimatu {
  const szkic = useKlimat((s) => s.szkic);

  return u.klimat ?? szkic;
}

type Zmiana = (k: UstawieniaKlimatu) => UstawieniaKlimatu;

export function zmienKlimat(zmiana: Zmiana, gest: string | null = null): void {
  if (useUklad.getState().uklad?.klimat) zmienUklad((u) => zKlimatem({ ...u, klimat: zmiana(u.klimat!) }), gest && `klimat:${gest}`);
  else useKlimat.setState((s) => ({ szkic: zmiana(s.szkic) }));
}

export function poloz(): void {
  const { szkic } = useKlimat.getState();
  zmienUklad((u) => {
    const r = polozKlimat(zObwiednia(u), szkic);

    return r.ok ? r.uklad : u;
  });
  ustaw({ pokaz: 'obwiednia', zaznaczone: null, wskazane: null, narzedzie: null, ...Z_OBWIEDNIA });
  zamknijKlimat();
}

export function zdejmij(): void {
  const { uklad } = useUklad.getState();

  if (uklad?.klimat) {
    const { pominiete: _, ...szkic } = uklad.klimat;
    useKlimat.setState({ szkic });
  }

  zmienUklad(usunKlimat);
  ustaw({ pokaz: 'obwiednia' });
  zamknijKlimat();
}

export const miastoUstawien = ({ miejscowosc }: UstawieniaKlimatu): Miasto | undefined => MIASTA.find((m) => m.nazwa === miejscowosc);

export const wMiejscowosci = (nazwa: string | null): Zmiana => (przed) => {
  const { miejscowosc: _, ...k } = przed;
  const m = MIASTA.find((q) => q.nazwa === nazwa);

  return m ? { ...k, miejscowosc: m.nazwa, wysokoscNpm: m.stacjaNpm, snieg: { ...k.snieg, strefa: m.snieg }, wiatr: { ...k.wiatr, strefa: m.wiatr } } : k;
};

export const zeSniegiem = (zmiana: Partial<UstawieniaKlimatu['snieg']>): Zmiana => (k) => ({ ...k, snieg: { ...k.snieg, ...zmiana } });

export const zWiatrem = (zmiana: Partial<UstawieniaKlimatu['wiatr']>): Zmiana => (k) => ({ ...k, wiatr: { ...k.wiatr, ...zmiana } });

export const zHala = (zmiana: Partial<UstawieniaKlimatu['hala']>): Zmiana => (k) => ({ ...k, hala: { ...k.hala, ...zmiana } });

export const bezWlasnegoSniegu: Zmiana = (k) => {
  const { wlasneSk: _, ...snieg } = k.snieg;

  return { ...k, snieg };
};

export const bezWlasnegoWiatru: Zmiana = (k) => {
  const { wlasneQp: _, ...wiatr } = k.wiatr;

  return { ...k, wiatr };
};

export const zAttyka = (attyka: number): Zmiana => (k) => {
  const { attyka: _, ...hala } = k.hala;

  return { ...k, hala: attyka > 0 ? { ...hala, attyka } : hala };
};

export const ramaSkrajna = (tak: boolean): Zmiana => (k) => {
  const { odSzczytu: _, ...hala } = k.hala;

  return { ...k, hala: tak ? { ...hala, odSzczytu: 0 } : hala };
};
