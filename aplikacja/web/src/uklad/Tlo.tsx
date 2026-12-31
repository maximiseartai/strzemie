import { useMemo } from 'react';
import type { Uklad } from '@strzemie/uklady';
import type { Okno } from '../kamera/prawo.ts';
import type { Kamera } from '../kamera/rzut.ts';
import { zakresWokol, type Plaszczyzna, type Zakres } from '../siatka/linie.ts';
import { Siatka } from '../siatka/Siatka.tsx';
import { linie, type Os } from './model.ts';
import { plaszczyznaRobocza, poziomRoboczy } from './przyciaganie.ts';
import { useRysowanie } from './stan.ts';

const PUSTA_KARTKA: Zakres = { x: [-1, 7], y: [0, 4], z: [-5, 1] };

const WOKOL_KONSTRUKCJI_M = 2;

export function useRysowana(u: Uklad, k: Kamera): Plaszczyzna | null {
  const rysuje = useRysowanie((s) => s.narzedzie === 'pret' || s.ciagnie !== null);
  const od = useRysowanie((s) => s.od);
  const plaszczyzna = useRysowanie((s) => s.plaszczyzna);
  const poziom = useRysowanie((s) => s.poziom);

  if (!rysuje) return null;

  const w = { od, plaszczyzna, poziom };
  const os: Os = plaszczyznaRobocza(k, w);

  return { os, wartosc: poziomRoboczy(u, k, os, w) };
}

export function Tlo({ u, k, okno, telefon, rysowana }: { u: Uklad; k: Kamera; okno: Okno; telefon: boolean; rysowana: Plaszczyzna | null }) {
  const zakres = useMemo(() => (u.wezly.length === 0 ? PUSTA_KARTKA : zakresWokol(u.wezly, WOKOL_KONSTRUKCJI_M)), [u.wezly]);
  const podloga = linie(u, 'y')[0] ?? 0;

  return <Siatka k={k} okno={okno} zakres={zakres} podloga={podloga} telefon={telefon} rysowana={rysowana} domyslnie={rysowana !== null || u.prety.length === 0} />;
}
