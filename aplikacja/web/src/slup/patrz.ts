import { patrzZ } from '../kamera/ekran.ts';
import { katyKamery, KIERUNKI_KAMERY } from '../kamera/rzut.ts';
import type { IdWidoku } from '../scena/kadr.ts';
import { ustawStan } from './stan.ts';

export function patrz(widok: IdWidoku): void {
  ustawStan({ widok });
  patrzZ(katyKamery(KIERUNKI_KAMERY[widok]));
}
