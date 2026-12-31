import { pozaProgiem, wypisz, zmierz } from './pomiar.ts';
import type { Grupa } from './szukaj.ts';

export const BELEK_W_GRUPIE = 200;

const CZESCI_GRUPY = 3;

const WATKOW_CZESCI = 2;

export async function sprawdzCzesc(grupa: Grupa, czesc: 1 | 2 | 3): Promise<void> {
  const numery = Array.from({ length: BELEK_W_GRUPIE }, (_, nr) => nr).filter((nr) => Math.floor((nr * CZESCI_GRUPY) / BELEK_W_GRUPIE) === czesc - 1);

  console.log(`Belki od ${numery[0]} do ${numery.at(-1)} z ${BELEK_W_GRUPIE}`);

  const pomiary = await zmierz(numery.map((nr) => ({ grupa, nr, ziarno: 0 })), WATKOW_CZESCI);

  wypisz(pomiary);

  const bledy = pozaProgiem(pomiary);

  console.log(bledy.length === 0 ? '\nProgi dotrzymane.' : `\n${bledy.join('\n')}`);
  process.exitCode = bledy.length === 0 ? 0 : 1;
}
