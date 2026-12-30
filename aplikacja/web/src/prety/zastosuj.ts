/** Zmiana belki jednym kliknięciem, z której można się od razu wycofać. */
import type { Projekt } from '@strzemie/silnik';
import { powiadom } from '../api/powiadomienia.tsx';
import { zmienRaz } from '../dane/edycja.ts';
import { cofnij, useProjekt } from '../stan/projekt.ts';

export function zastosuj(zmiana: (p: Projekt) => Projekt, tytul: string): void {
  const { projekt: przed } = useProjekt.getState();
  zmienRaz(zmiana);
  powiadom({ tytul, przycisk: 'Cofnij', onPrzycisk: () => cofnijDo(przed) });
}

/** Późniejsze zmiany też się cofają, ale można je ponowić. W innej otwartej belce nic się nie dzieje. */
export function cofnijDo(projekt: Projekt): void {
  while (useProjekt.getState().przeszlosc.includes(projekt)) cofnij();
}
