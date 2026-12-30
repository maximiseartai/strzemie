/** Połączenie między obrazem 3D a elementami HTML nad nim. Zmienia się poza Reactem, bo kamera rusza się co klatkę. */
import type { CameraControlsImpl } from '@react-three/drei';
import type { PerspectiveCamera } from 'three';
import { KOLUMNY, WIERSZE } from './pola.ts';
import type { IdWidoku } from './kadr.ts';
import type { Rozpad } from './rozpad.ts';

/** To, co w tej chwili widać: kształt belki, który zna też karta graficzna. Zmienia się co klatkę, więc nie przechodzi przez Reacta. */
export interface StanObrazu {
  /** Tablica pól (pola.ts). */
  dane: Float32Array;
  /** Ile razy powiększone jest ugięcie i skręcenie. */
  skala: number;
  skret: number;
  /** Belka w kawałkach. null = belka jest cała. */
  rozpad: Rozpad | null;
}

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
  obraz: StanObrazu;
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
  obraz: { dane: new Float32Array(KOLUMNY * WIERSZE * 4), skala: 1, skret: 1, rozpad: null },
});
