/** Spis widoków. Zakładki i menu powstają z tej listy, więc nowy widok dopisuje się tylko tutaj. */
import { lazy, type ComponentType } from 'react';
import type { Strona, WidokBelki } from '../stan/widok.ts';

interface Wpis<T extends string> {
  id: T;
  nazwa: string;
  Widok: ComponentType;
  /** Mówi o programie, a nie o tej belce, więc w menu stoi w osobnej grupie. */
  oProgramie?: true;
  /** Moduł jeszcze nic nie rysuje, więc nie ma do niego wejścia. Po zbudowaniu widoku usuń to pole. */
  pusty?: true;
}

type Wczytaj = () => Promise<{ default: ComponentType }>;
const wczytania: (() => Promise<unknown>)[] = [() => import('../notka/index.tsx'), () => import('../uniesie/Belka.tsx')];

function widok(wczytaj: Wczytaj): ComponentType {
  wczytania.push(wczytaj);
  return lazy(wczytaj);
}

// Program działa dalej, gdy serwer się zatrzyma, a widok, którego kodu wtedy brakuje, zamieniłby całą stronę w pustą. Dlatego po starcie pobieramy wszystkie.
globalThis.window?.addEventListener('load', () => { for (const wczytaj of wczytania) wczytaj().catch(() => undefined); }, { once: true });

/** Zakładki belki. Bryłę wstawia układ, bo musi wiedzieć, co ją zasłania. */
export const WIDOKI: readonly Wpis<Exclude<WidokBelki, '3d'>>[] = [
  { id: 'wykresy', nazwa: 'Wykresy', Widok: widok(() => import('./WidokWykresow.tsx')) },
  { id: 'proba', nazwa: 'Próba', Widok: widok(() => import('../proba/index.tsx')) },
  { id: 'obliczenia', nazwa: 'Obliczenia', Widok: widok(() => import('../obliczenia/index.tsx')) },
];

/** Strony dodatkowe, dostępne z menu. */
export const STRONY: readonly Wpis<Exclude<Strona, 'belka'>>[] = [
  { id: 'uniesie', nazwa: 'Ile jeszcze uniesie', Widok: widok(() => import('../uniesie/index.tsx')) },
  { id: 'prety', nazwa: 'Pręty na budowę', Widok: widok(() => import('../prety/index.tsx')) },
  { id: 'sprawdzenie', nazwa: 'Dokładność programu', oProgramie: true, Widok: widok(() => import('../sprawdzenie/index.tsx')) },
  { id: 'algorytm', nazwa: 'Szybki algorytm', oProgramie: true, Widok: widok(() => import('../algorytm/index.tsx')) },
];
