/** Web Worker z silnikiem. Sprawdza belki, które wybrał szybki algorytm. */
import type { WariantBelki } from '@strzemie/uproszczony';
import { ocen, type Zlecenie } from '@strzemie/edycja/znajdz/projekt';
import { zNaszegoWatku } from '../stan/watek.ts';

onmessage = zNaszegoWatku<{ zlecenie: Zlecenie; warianty: WariantBelki[] }>(({ zlecenie, warianty }) => postMessage(warianty.map((w) => ocen(zlecenie, w))));
