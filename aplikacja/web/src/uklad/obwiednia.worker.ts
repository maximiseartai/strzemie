/** Obwiednia dużej ramy poza wątkiem ekranu, żeby węzeł w ręku szedł za palcem. */
import type { StanKombinacji } from '@strzemie/silnik';
import type { Uklad } from '@strzemie/uklady';
import { policzObwiednie } from './obwiednia.ts';

self.onmessage = ({ data: { u, stan } }: MessageEvent<{ u: Uklad; stan: StanKombinacji }>) => self.postMessage(policzObwiednie(u, stan));
