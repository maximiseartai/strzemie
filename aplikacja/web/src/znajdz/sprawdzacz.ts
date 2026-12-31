/** Web Worker z silnikiem. Sprawdza belki, które wybrał szybki algorytm. */
import type { WariantBelki } from '@strzemie/uproszczony';
import { ocen, type Zlecenie } from '@strzemie/edycja/znajdz/projekt';

onmessage = ({ data: { zlecenie, warianty } }: MessageEvent<{ zlecenie: Zlecenie; warianty: WariantBelki[] }>) => postMessage(warianty.map((w) => ocen(zlecenie, w)));
