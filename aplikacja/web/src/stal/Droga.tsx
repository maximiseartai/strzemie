import { useEffect, useMemo } from 'react';
import { skadDaneBelki } from '@strzemie/edycja/droga-stali';
import type { BelkaStalowaUkladu, Uklad } from '@strzemie/uklady';
import { czytajDroge } from '../droga/czytaj.ts';
import { TrescDrogi } from '../droga/Panel.tsx';
import { useDroga, zamknijDroge } from '../droga/stan.ts';
import type { Dokumenty } from '../droga/wiersze.ts';
import { pokazPanel, useWidok } from '../stan/widok.ts';
import { otworzGrupe } from './klawisze.ts';
import type { Grupa } from './stan.ts';

const GDZIE_WPISAC: readonly (readonly [RegExp, Grupa | 'norma'])[] = [
  [/^wezly\./u, 'rozpietosc'], [/\.rozklad\./u, 'rozpietosc'], [/\.strop\.warstwy\./u, 'strop'], [/\.strop\.(?:q|scianki|uzytkowanie)$/u, 'uzytkowe'], [/^przekroje\./u, 'profil'],
  [/^elementy\.\d+\.gatunek$/u, 'stal'], [/^elementy\.\d+\.(?:metoda|obciazenieNa|ugiecieGraniczne|oparcie)$/u, 'norma'],
];

export function otworzPoleStali(pole: string): (() => void) | null {
  const grupa = GDZIE_WPISAC.find(([wzor]) => wzor.test(pole))?.[1];

  if (!grupa) return null;

  return () => { if (grupa === 'norma') pokazPanel('norma'); else otworzGrupe(grupa); };
}

export const dokumentyStali = (u: Uklad, b: BelkaStalowaUkladu): Dokumenty => ({ projekt: null, teczka: null, element: null, skad: skadDaneBelki(u, b), zRamy: true, otworzWRamie: otworzPoleStali });

export function DrogaStali({ u, b }: { u: Uklad; b: BelkaStalowaUkladu }) {
  const otwarta = useDroga((s) => s.otwarta);
  const obokKrokow = useWidok((s) => s.widok === 'obliczenia');
  const dokumenty = useMemo(() => dokumentyStali(u, b), [u, b]);
  const droga = useMemo(() => otwarta && czytajDroge(b.kroki.find((g) => g.id === otwarta.sprawdzenie)?.kroki ?? [], otwarta, dokumenty), [b, otwarta, dokumenty]);
  const jest = droga !== null;

  useEffect(() => { if (!jest) zamknijDroge(); }, [jest]);

  return droga ? <TrescDrogi droga={droga} zOpisem={!obokKrokow} /> : null;
}
