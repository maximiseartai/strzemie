/** Belka w trzech stanach, w tej samej kresce co reszta ikon: rysa od spodu, wyciągnięty pręt i dwa kawałki. */
import type { RodzajPrzystanku } from './zdarzenia.ts';

const KSZTALT: Record<RodzajPrzystanku, string> = {
  rysa: 'M1 6h22v12H1zM12.5 18l-2.5-3 4-2-2-3.5',
  plyniecie: 'M1 5q11 7 22 0v10q-11 8-22 0zM5 13q7 4 14 0',
  pekniecie: 'M1 4l9 5-2 3 2 2-2 5-7-4zM23 4l-9 5-1 3 2 2-1 5 9-4z',
};

export const ROZMIAR_PIKTOGRAMU = 20;

export const Piktogram = ({ rodzaj }: { rodzaj: RodzajPrzystanku }) => (
  <svg width={ROZMIAR_PIKTOGRAMU} height={ROZMIAR_PIKTOGRAMU} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={KSZTALT[rodzaj]} />
  </svg>
);
