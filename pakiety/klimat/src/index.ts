/** Śnieg i wiatr na ramę hali: z danych hali gotowe schematy i każdy krok rachunku. Zakres i założenia: docs/KLIMAT.md. */
import type { DaneHali } from './dane.ts';
import { policzSnieg } from './snieg.ts';
import { policzWiatr } from './wiatr.ts';

export { cisnienieZNormy } from './wiatr.ts';

import type { Czesc } from './wynik.ts';

export { zDach, zDaneHali, type Dach, type DaneHali } from './dane.ts';

export { MIASTA, ZRODLA_MIAST, type Miasto } from './miasta.ts';

export { daneHali, klimatRamy, polozKlimat, usunKlimat, schematyCzesci, zKlimatem, type KlimatNaRamie } from './na-ramie.ts';

export { OPIS_TERENU_SNIEGU, OPIS_TERENU_WIATRU } from './tereny.ts';

export type { Czesc, Grupa, Pasmo, Rozdzial, Schemat } from './wynik.ts';

export { cisnienieSzczytowe, predkoscPodstawowa } from './cisnienie.ts';

export { obciazenieGruntu } from './snieg.ts';

export { halaZRamy, naRame, type HalaZRamy, type KlimatRamy, type Odpowiedz } from './rama.ts';

export interface Klimat {
  snieg: Czesc;
  wiatr: Czesc;
}

/** Śnieg i wiatr osobno, bo hala za wysoka na wiatr nadal ma swój śnieg. */
export const policzKlimat = (dane: DaneHali): Klimat => ({ snieg: policzSnieg(dane), wiatr: policzWiatr(dane) });
