import { useEffect, useMemo } from 'react';
import type { PoliczonaStal } from '@strzemie/edycja/belka-stalowa';
import { skadDanePreta } from '@strzemie/edycja/droga-preta';
import { skadDaneBelki } from '@strzemie/edycja/droga-stali';
import type { Uklad } from '@strzemie/uklady';
import { czytajDroge } from '../droga/czytaj.ts';
import { TrescDrogi } from '../droga/Panel.tsx';
import { useDroga, zamknijDroge } from '../droga/stan.ts';
import type { Dokumenty } from '../droga/wiersze.ts';
import { pokazPanel, useWidok } from '../stan/widok.ts';
import { otworzGrupe } from './klawisze.ts';
import type { Grupa } from './stan.ts';

type Miejsca = readonly (readonly [RegExp, Grupa | 'norma'])[];

const W_ELEMENCIE: Miejsca = [[/^elementy\.\d+\.gatunek$/u, 'stal'], [/^elementy\.\d+\.(?:metoda|obciazenieNa|ugiecieGraniczne|oparcie)$/u, 'norma']];

const GDZIE_WPISAC: Miejsca = [
  [/^wezly\./u, 'rozpietosc'], [/\.rozklad\./u, 'rozpietosc'], [/\.strop\.warstwy\./u, 'strop'], [/\.strop\.(?:q|scianki|uzytkowanie)$/u, 'uzytkowe'], [/^przekroje\./u, 'profil'],
  ...W_ELEMENCIE,
];

const otworzPole = (miejsca: Miejsca) => (pole: string): (() => void) | null => {
  const grupa = miejsca.find(([wzor]) => wzor.test(pole))?.[1];

  if (!grupa) return null;

  return () => { if (grupa === 'norma') pokazPanel('norma'); else otworzGrupe(grupa); };
};

export const otworzPoleStali = otworzPole(GDZIE_WPISAC);

const jestCalymDokumentem = ({ prety }: Uklad): boolean => prety.length === 1;

export const dokumentyStali = (u: Uklad, b: PoliczonaStal): Dokumenty => ({
  projekt: null, teczka: null, element: null, skad: b.rodzaj === 'dowolna' ? skadDanePreta(u, b) : skadDaneBelki(u, b), zRamy: true, otworzWRamie: jestCalymDokumentem(u) ? otworzPoleStali : otworzPole(W_ELEMENCIE),
});

export function DrogaStali({ u, b }: { u: Uklad; b: PoliczonaStal }) {
  const otwarta = useDroga((s) => s.otwarta);
  const obokKrokow = useWidok((s) => s.widok === 'obliczenia');
  const dokumenty = useMemo(() => dokumentyStali(u, b), [u, b]);
  const droga = useMemo(() => otwarta && czytajDroge(b.kroki.find((g) => g.id === otwarta.sprawdzenie)?.kroki ?? [], otwarta, dokumenty), [b, otwarta, dokumenty]);
  const jest = droga !== null;

  useEffect(() => { if (!jest) zamknijDroge(); }, [jest]);

  return droga ? <TrescDrogi droga={droga} zOpisem={!obokKrokow} /> : null;
}
