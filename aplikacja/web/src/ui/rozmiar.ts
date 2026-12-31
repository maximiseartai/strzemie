import { useCallback, useRef, useState } from 'react';

export interface Rozmiar {
  readonly szer: number;
  readonly wys: number;
}

const NIEZMIERZONY: Rozmiar = { szer: 0, wys: 0 };

export function mierzTerazIPoZmianie(elementy: Iterable<Element>, zmierz: () => void, poZmianie = zmierz): () => void {
  zmierz();
  const obserwator = new ResizeObserver(poZmianie);

  for (const element of elementy) obserwator.observe(element);

  return () => obserwator.disconnect();
}

const caly = (el: HTMLElement): Rozmiar => ({ szer: el.clientWidth, wys: el.clientHeight });

function bezOdstepow(el: HTMLElement): Rozmiar {
  const { paddingLeft, paddingRight, paddingTop, paddingBottom } = getComputedStyle(el);

  return { szer: el.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight), wys: el.clientHeight - parseFloat(paddingTop) - parseFloat(paddingBottom) };
}

function usePomiar(zmierz: (el: HTMLElement) => Rozmiar, start: Rozmiar) {
  const element = useRef<HTMLDivElement>(null);
  const [rozmiar, ustaw] = useState(start);

  const podlacz = useCallback((el: HTMLDivElement) => {
    element.current = el;

    const przestan = mierzTerazIPoZmianie([el], () => {
      const jestUkryty = el.clientWidth === 0;
      const nowy = zmierz(el);
      ustaw((stary) => (jestUkryty || (stary.szer === nowy.szer && stary.wys === nowy.wys) ? stary : nowy));
    });

    return () => {
      przestan();
      element.current = null;
    };
  }, [zmierz]);

  return [podlacz, rozmiar, element] as const;
}

export const useRozmiar = (start = NIEZMIERZONY) => usePomiar(caly, start);

export const useRozmiarTresci = (start = NIEZMIERZONY) => usePomiar(bezOdstepow, start);
