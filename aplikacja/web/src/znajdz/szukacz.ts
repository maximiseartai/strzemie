/** Web Worker z szybkim algorytmem. Jest ich kilka i każdy bierze następną porcję przekrojów. */
import { przejrzyj } from '@strzemie/edycja/znajdz/siatka';
import { odpowiadaj } from '../stan/pracownik.ts';
import type { UmowaPrzegladu } from './praca.ts';

odpowiadaj<UmowaPrzegladu>(({ zadanie, porcja }) => przejrzyj(zadanie, porcja));
