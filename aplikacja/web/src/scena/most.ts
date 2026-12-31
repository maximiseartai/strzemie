/** Połączenie między obrazem 3D a elementami HTML nad nim. Zmienia się poza Reactem, bo kamera rusza się co klatkę. */
import type { RekaKamery } from '../kamera/reka.ts';
import type { PerspectiveCamera } from 'three';
import { KOLUMNY, WIERSZE } from './pola.ts';
import type { IdWidoku, Okno } from './kadr.ts';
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

/** Kamera widziana z zewnątrz sceny. */
export const W_REKU_BELKA = 'belka';

export type KoniecRuchu = 'nie' | 'tak' | 'odwolaj';

export interface Sterowanie {
  readonly reka: RekaKamery<Okno>;
  jedzie: () => boolean;
  /** Cała belka z wybranej strony. */
  ustawWidok: (widok: IdWidoku) => void;
  /** Cała belka z tej strony, z której ktoś właśnie patrzy. */
  calosc: () => void;
  /** Kroki z klawiatury: obrót w radianach i logarytm przybliżenia. */
  obroc: (obrot: number, wzniesienie: number) => void;
  przybliz: (ile: number) => void;
}

export interface Most {
  kamera: PerspectiveCamera | null;
  sterowanie: Sterowanie | null;
  /** Obraz przeszedł z całej belki do jej części albo z powrotem. */
  naCzesc: (tylkoCzesc: boolean) => void;
  /** Zmieniła się strona, z której patrzymy. null = ktoś obrócił belkę po swojemu. */
  naKierunek: (kierunek: IdWidoku | null) => void;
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
  kamera: null, sterowanie: null, naCzesc: () => {}, naKierunek: () => {}, odswiez: () => {}, nakladki: new Set(), etykiety: [],
  obraz: { dane: new Float32Array(KOLUMNY * WIERSZE * 4), skala: 1, skret: 1, rozpad: null },
});
