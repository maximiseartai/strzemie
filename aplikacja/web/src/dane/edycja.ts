import type { Projekt } from '@strzemie/silnik';
import { cofnij, useProjekt, zakonczGest, zmienProjekt } from '../stan/projekt.ts';
import { zaznacz, type Zaznaczenie } from '../stan/widok.ts';

export * from '@strzemie/edycja/belka';

let baza: { klucz: string; projekt: Projekt } | null = null;

/**
 * Zmiana w trakcie wpisywania lub przeciągania. Zawsze liczymy ją od projektu sprzed gestu: przy wpisywaniu „12”
 * belka ma przez chwilę 1 m, a obciążenia i tak wracają na swoje miejsca.
 */
export function edytuj(klucz: string, zmiana: (p: Projekt) => Projekt): void {
  const trwa = useProjekt.getState().gest === klucz && baza?.klucz === klucz;
  if (!trwa) baza = { klucz, projekt: useProjekt.getState().projekt };
  const { projekt } = baza!;
  zmienProjekt(() => zmiana(projekt), klucz);
}

/** Wycofuje rozpoczęte wpisywanie, jakby go nie było. Nie da się go ponowić. */
export function odwolajGest(): void {
  zakonczGest();
  cofnij();
  useProjekt.setState({ przyszlosc: [] });
}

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
