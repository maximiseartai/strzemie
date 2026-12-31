/** Płynne dojście kilku liczb do celu, które każde chwycenie przerywa. Kto prosi o mniej ruchu, dostaje wynik od razu. */
import { useEffect, useRef } from 'react';
import { mniejRuchu } from '../stan/zniszczenie.ts';
import { usePrzemieszczenia } from './stan.ts';
import { wymagane } from '@strzemie/silnik/krotki';

type Stan = ReturnType<typeof usePrzemieszczenia.getState>;
const CZAS = 600;

export function usePlynnie(odczytaj: (s: Stan) => readonly number[], nadaj: (v: number[]) => void): (cel: readonly number[]) => void {
  const id = useRef(0);
  useEffect(() => {
    const przerwij = () => cancelAnimationFrame(id.current);
    window.addEventListener('pointerdown', przerwij, true);
    return () => { przerwij(); window.removeEventListener('pointerdown', przerwij, true); };
  }, []);
  return (cel) => {
    cancelAnimationFrame(id.current);
    if (mniejRuchu()) { nadaj([...cel]); return; }
    const od = odczytaj(usePrzemieszczenia.getState());
    const start = performance.now();
    const klatka = (t: number) => {
      const u = Math.min(Math.max(t - start, 0) / CZAS, 1);
      // Ta sama krzywa co --ease-out, w przybliżeniu.
      const e = 1 - (1 - u) ** 4;
      nadaj(cel.map((v, i) => (u === 1 ? v : wymagane(od[i], 'początek') + (v - wymagane(od[i], 'początek')) * e)));
      if (u < 1) id.current = requestAnimationFrame(klatka);
    };
    id.current = requestAnimationFrame(klatka);
  };
}
