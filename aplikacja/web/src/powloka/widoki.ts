/** Spis widoków. Zakładki i menu powstają z tej listy, więc nowy widok dopisuje się tylko tutaj. */
import { lazy, type ComponentType } from 'react';
import type { Strona, WidokBelki } from '../stan/widok.ts';

interface Wpis<T extends string> {
  id: T;
  nazwa: string;
  Widok: ComponentType;
  /** Moduł jeszcze nic nie rysuje, więc nie ma do niego wejścia. Po zbudowaniu widoku usuń to pole. */
  pusty?: true;
}

/** Zakładki belki. Bryłę wstawia układ, bo musi wiedzieć, co ją zasłania. */
export const WIDOKI: readonly Wpis<Exclude<WidokBelki, '3d'>>[] = [
  { id: 'wykresy', nazwa: 'Wykresy', Widok: lazy(() => import('./WidokWykresow.tsx')) },
  { id: 'proba', nazwa: 'Próba', Widok: lazy(() => import('../proba/index.tsx')), pusty: true },
  { id: 'obliczenia', nazwa: 'Obliczenia', Widok: lazy(() => import('../obliczenia/index.tsx')) },
];

/** Strony dodatkowe, dostępne z menu. */
export const STRONY: readonly Wpis<Exclude<Strona, 'belka'>>[] = [
  { id: 'uniesie', nazwa: 'Ile jeszcze uniesie', Widok: lazy(() => import('../uniesie/index.tsx')) },
  { id: 'prety', nazwa: 'Pręty na budowę', Widok: lazy(() => import('../prety/index.tsx')) },
  { id: 'algorytm', nazwa: 'Szybki algorytm', Widok: lazy(() => import('../algorytm/index.tsx')), pusty: true },
  { id: 'sprawdzenie', nazwa: 'Sprawdzenie', Widok: lazy(() => import('../sprawdzenie/index.tsx')) },
];
