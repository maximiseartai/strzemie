/** To, na co użytkownik patrzy. Nie wpływa na obliczenia i nie jest zapisywane w projekcie. */
import { create } from 'zustand';
import type { IdStanu } from '@strzemie/silnik';

export type Zaznaczenie =
  | { rodzaj: 'obciazenie'; id: string }
  | { rodzaj: 'podpora'; id: string }
  | { rodzaj: 'prety'; id: string }
  | { rodzaj: 'strzemiona'; id: string };

/** Co pokazują kolory na belce 3D. */
export type IdMapy = 'brak' | 'wytezenie' | 'ugiecie' | 'betonNaprezenia' | 'stalNaprezenia' | 'rysy';

interface StanWidoku {
  /** Wskazane miejsce na belce, m. Wspólne dla schematu, wykresów, przekroju i 3D. null = nic nie wskazano. */
  x: number | null;
  /** Miejsce, dla którego pokazujemy przekrój, gdy nic nie jest wskazane. Klik przypina, najechanie tylko podgląda. */
  xPrzypiety: number | null;
  stan: IdStanu;
  mapa: IdMapy;
  zaznaczenie: Zaznaczenie | null;
  /** Czy belka 3D jest przecięta w miejscu przekroju. */
  ciecie: boolean;
}

export const useWidok = create<StanWidoku>(() => ({
  x: null,
  xPrzypiety: null,
  stan: 'teraz',
  mapa: 'wytezenie',
  zaznaczenie: null,
  ciecie: false,
}));

export const wskazX = (x: number | null): void => useWidok.setState((s) => (s.x === x ? s : { x }));
export const przypnijX = (x: number | null): void => useWidok.setState({ xPrzypiety: x });
export const zaznacz = (zaznaczenie: Zaznaczenie | null): void => useWidok.setState({ zaznaczenie });
