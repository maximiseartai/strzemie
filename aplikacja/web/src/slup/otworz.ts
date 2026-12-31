/** Drogi do słupa: z ramy i z belki, która na nim leży. Słup ze stropu otwiera `teczka/otworz.ts`, bo należy do niego. */
import type { Uklad } from '@strzemie/uklady';
import { otworzObok, powrotStad } from '../api/obok.ts';
import { pokazSlup, zamknijElement } from '../stan/uklad.ts';
import { useWidok } from '../stan/widok.ts';
import { powrotTutaj } from '../uklad/powrot.ts';
import { zacznijOd } from './stan.ts';

/** Obraz podjeżdża z miejsca, w którym słup było widać w ramie, więc widać, skąd się wziął. Czyta to pierwszy kadr. */
export const zRamy = { jest: false };

const naSlup = (): void => useWidok.setState({ strona: 'belka', widok: '3d', panel: null, otwarte: null, zaznaczenie: null, x: null, xPrzypiety: null });

/** Słup z konstrukcji na ekranie. Dokument zostaje ten sam. @param zestaw numer zestawu sił, z którym się otwiera. Brak = ten, który decyduje */
export function otworzSlupRamy(idPreta: string, zestaw: number | null = null): void {
  const { strona, widok } = useWidok.getState();
  // Obraz podjeżdża tylko z rysunku. W zestawieniu nie widać miejsca, z którego mógłby ruszyć.
  zRamy.jest = strona === 'belka' && widok === '3d';
  zacznijOd({ zestaw });
  pokazSlup(idPreta, powrotTutaj());
  naSlup();
}

/** Słup pod belką jest osobnym dokumentem, a „Wróć” oddaje belkę razem z jej historią. */
export async function otworzSlupPodBelka(uklad: Uklad, nazwaBelki: string): Promise<void> {
  if (await otworzObok(uklad, nazwaBelki)) naSlup();
}

export const wrocZeSlupa = (): void => void (powrotStad()?.wroc() ?? zamknijElement());
