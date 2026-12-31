/** Web Worker z szybkim algorytmem. Jest ich kilka i każdy bierze następną porcję przekrojów. */
import type { Porcja, Zadanie } from '@strzemie/uproszczony';
import { przejrzyj } from '@strzemie/edycja/znajdz/siatka';

onmessage = ({ data: { zadanie, porcja } }: MessageEvent<{ zadanie: Zadanie; porcja: Porcja }>) => postMessage(przejrzyj(zadanie, porcja));
