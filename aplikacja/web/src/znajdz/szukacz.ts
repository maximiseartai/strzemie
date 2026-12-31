/** Web Worker z szybkim algorytmem. Jest ich kilka i każdy bierze następną porcję przekrojów. */
import type { Porcja, Zadanie } from '@strzemie/uproszczony';
import { przejrzyj } from '@strzemie/edycja/znajdz/siatka';
import { zNaszegoWatku } from '../stan/watek.ts';

onmessage = zNaszegoWatku<{ zadanie: Zadanie; porcja: Porcja }>(({ zadanie, porcja }) => postMessage(przejrzyj(zadanie, porcja)));
