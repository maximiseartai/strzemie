import type { Projekt } from '@strzemie/silnik';
import { useProjekt, zakonczGest, zmienProjekt } from '../stan/projekt.ts';
import { zaznacz, type Zaznaczenie } from '../stan/widok.ts';

export * from '@strzemie/edycja/belka';

/**
 * Zmiana w trakcie wpisywania lub przeciągania. Zawsze liczymy ją od projektu sprzed gestu: przy wpisywaniu „12”
 * belka ma przez chwilę 1 m, a obciążenia i tak wracają na swoje miejsca.
 */
export const edytuj = (klucz: string, zmiana: (p: Projekt) => Projekt): void => zmienProjekt(zmiana, klucz, 'sprzedGestu');

/** Zmiana jednym kliknięciem, od razu osobny krok cofania. */
export function zmienRaz(zmiana: (p: Projekt) => Projekt): void {
  zakonczGest();
  zmienProjekt(zmiana);
}

/** Dodaje element i od razu go zaznacza, żeby jego dane były rozwinięte. */
export function dodaj(rodzaj: Zaznaczenie['rodzaj'], nowy: (p: Projekt) => { projekt: Projekt; id: string }): void {
  const { projekt, id } = nowy(useProjekt.getState().projekt);
  zmienRaz(() => projekt);
  zaznacz({ rodzaj, id });
}
