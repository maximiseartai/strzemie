/** Web Worker z rozpoznaniem powodu. */
import { policz, type Zadanie } from './licz.ts';
import { zNaszegoWatku } from '../stan/watek.ts';

onmessage = zNaszegoWatku<Zadanie>((zadanie) => postMessage(policz(zadanie)));
