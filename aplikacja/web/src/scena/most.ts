/** Połączenie między obrazem 3D a elementami HTML nad nim. Zmienia się poza Reactem, bo kamera rusza się co klatkę. */
import type { CameraControlsImpl } from '@react-three/drei';
import type { PerspectiveCamera } from 'three';
import type { IdWidoku } from './kadr.ts';

export interface Most {
  kamera: PerspectiveCamera | null;
  kontrolki: CameraControlsImpl | null;
  /** Widok, w którym stoi kamera. null = użytkownik ustawił ją po swojemu. */
  widok: IdWidoku | null;
  ustawWidok: (widok: IdWidoku) => void;
  /** Rysuje klatkę, gdy coś się zmieniło. */
  odswiez: () => void;
  /** Funkcje, które po ruchu kamery przesuwają etykiety i uchwyt. */
  nakladki: Set<() => void>;
  /** Etykiety widoczne w tej chwili, px. Chwyta się je tak samo jak strzałki, do których należą. */
  etykiety: readonly PoleEtykiety[];
}

export interface PoleEtykiety {
  /** Numer w `elementy`. */
  element: number;
  lewa: number;
  gora: number;
  szerokosc: number;
  wysokosc: number;
}

export const nowyMost = (): Most => ({
  kamera: null, kontrolki: null, widok: 'start', ustawWidok: () => {}, odswiez: () => {}, nakladki: new Set(), etykiety: [],
});
