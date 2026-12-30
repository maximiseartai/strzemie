/** Web Worker z rozpoznaniem powodu. */
import { policz, type Zadanie } from './licz.ts';

onmessage = ({ data }: MessageEvent<Zadanie>) => postMessage(policz(data));
