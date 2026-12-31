import { odczytajJson } from '@strzemie/silnik/granica';
import { z } from 'zod';
import { create } from 'zustand';

import { doPamieci, zPamieci } from '../stan/pamiec-przegladarki.ts';

const KLUCZ = 'strzemie.siatka';

const NAJWIEKSZY_ROZSTAW_M = 100;

const NAJMNIEJSZY_ROZSTAW_M = 0.01;

interface Zapamietane {
  widac: boolean | null;
  rozstaw: number | null;
}

interface StanSiatki extends Zapamietane {
  domyslnie: boolean;
  krokNaEkranie: number;
}

const NIC: Zapamietane = { widac: null, rozstaw: null };

const zZapamietane = z.object({ widac: z.boolean().nullable().catch(null), rozstaw: z.number().nullable().catch(null) });

const poprawny = (v: number | null): number | null => (v !== null && v >= NAJMNIEJSZY_ROZSTAW_M && v <= NAJWIEKSZY_ROZSTAW_M ? v : null);

export function odczytajSiatke(tekst: string | null): Zapamietane {
  if (tekst === null) return NIC;

  const w = odczytajJson(zZapamietane, tekst);

  return w.ok ? { widac: w.dane.widac, rozstaw: poprawny(w.dane.rozstaw) } : NIC;
}

export const useSiatka = create<StanSiatki>(() => ({ ...odczytajSiatke(zPamieci(KLUCZ, z.string())), domyslnie: false, krokNaEkranie: 1 }));

const zapisz = (zmiana: Partial<Zapamietane>): void => {
  useSiatka.setState(zmiana);
  const { widac, rozstaw } = useSiatka.getState();
  doPamieci(KLUCZ, JSON.stringify({ widac, rozstaw }));
};

export const widacSiatke = ({ widac, domyslnie }: StanSiatki): boolean => widac ?? domyslnie;

export const pokazSiatke = (widac: boolean): void => zapisz({ widac });

export const przelaczSiatke = (): void => pokazSiatke(!widacSiatke(useSiatka.getState()));

export const ustawRozstaw = (rozstaw: number | null): void => zapisz({ rozstaw: poprawny(rozstaw) });

export const ustawDomyslna = (domyslnie: boolean): void => useSiatka.setState({ domyslnie });

export const ustawKrokNaEkranie = (krokNaEkranie: number): void => useSiatka.setState({ krokNaEkranie });
