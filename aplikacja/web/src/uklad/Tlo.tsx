import { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import type { Uklad } from '@strzemie/uklady';
import type { Okno } from '../kamera/prawo.ts';
import type { Kamera } from '../kamera/rzut.ts';
import { zakresWokol, type Plaszczyzna, type Zakres } from '../siatka/linie.ts';
import { Siatka } from '../siatka/Siatka.tsx';
import type { PoleTekstu } from '../ui/etykiety.ts';
import { linie, OSIE, type Os, type Punkt } from '@strzemie/edycja/uklad';
import { naroznikiOsi } from './osie.ts';
import { plaszczyznaRobocza, poziomRoboczy } from './przyciaganie.ts';
import { useRysowanie } from './stan.ts';

const PUSTA_KARTKA: Zakres = { x: [-1, 7], y: [0, 4], z: [-5, 1] };

const WOKOL_KONSTRUKCJI_M = 2;

const DO_RYSOWANIA_M = { x: 8, y: 6, z: 6 } as const;

const ROSNIE_CO_M = 2;

export function zakresRysowania(wezly: readonly Punkt[], kursor: Punkt | null): Zakres {
  if (wezly.length === 0) return PUSTA_KARTKA;

  const { x, y, z } = zakresWokol(kursor ? [...wezly, kursor] : wezly, WOKOL_KONSTRUKCJI_M);

  return {
    x: [x[0], Math.max(x[1], x[0] + DO_RYSOWANIA_M.x)],
    y: [y[0], Math.max(y[1], y[0] + DO_RYSOWANIA_M.y)],
    z: [Math.min(z[0], z[1] - DO_RYSOWANIA_M.z), z[1]],
  };
}

export function useRysowana(u: Uklad, k: Kamera): Plaszczyzna | null {
  const rysuje = useRysowanie((s) => s.narzedzie === 'pret' || s.ciagnie !== null);
  const od = useRysowanie((s) => s.od);
  const plaszczyzna = useRysowanie((s) => s.plaszczyzna);
  const poziom = useRysowanie((s) => s.poziom);

  if (!rysuje) return null;

  const w = { od, plaszczyzna, poziom };
  const os: Os = plaszczyznaRobocza(u, k, w);

  return { os, wartosc: poziomRoboczy(u, k, os, w) };
}

export function Tlo({ u, k, okno, telefon, rysowana, zajete }: { u: Uklad; k: Kamera; okno: Okno; telefon: boolean; rysowana: Plaszczyzna | null; zajete: readonly PoleTekstu[] }) {
  const kursor = useRysowanie(useShallow((s) => (s.cel ? OSIE.map((os) => Math.round(s.cel![os] / ROSNIE_CO_M) * ROSNIE_CO_M) : null)));

  const osie = useRysowanie((s) => s.osie);

  const zakres = useMemo(() => {
    const punkty = [...u.wezly, ...naroznikiOsi(osie)];

    if (!rysowana && punkty.length > 0) return zakresWokol(punkty, WOKOL_KONSTRUKCJI_M);

    return zakresRysowania(punkty, kursor && { x: kursor[0]!, y: kursor[1]!, z: kursor[2]! });
  }, [u.wezly, osie, kursor, rysowana]);

  const podloga = linie(u, 'y')[0] ?? 0;

  return <Siatka k={k} okno={okno} zakres={zakres} podloga={podloga} telefon={telefon} rysowana={rysowana} zajete={zajete} domyslnie={rysowana !== null || u.prety.length === 0} />;
}
