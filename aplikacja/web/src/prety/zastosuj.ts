/** Zmiana belki jednym kliknięciem, z której można się od razu wycofać. */
import type { Projekt } from '@strzemie/silnik';
import { powiedzOZmianie } from '../api/dymek-cofania.ts';
import { zmienRaz } from '../dane/edycja.ts';

export function zastosuj(zmiana: (p: Projekt) => Projekt, tytul: string): void {
  zmienRaz(zmiana);
  powiedzOZmianie(tytul);
}
