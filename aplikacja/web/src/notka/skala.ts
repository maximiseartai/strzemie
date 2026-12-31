import { useLayoutEffect, useRef, useState, type RefObject } from 'react';

/** Szerokość treści i całej kartki w pikselach CSS: 174 mm i 210 mm przy 96 pikselach na cal. */
export const SZER_TRESCI = 657;
const SZER_KARTKI = 794;

export const formatDaty = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' });

/** Kartka mieści się w oknie na szerokość, ale nigdy nie jest większa niż na papierze. */
export function useSkala(): [RefObject<HTMLDivElement | null>, number] {
  const ref = useRef<HTMLDivElement>(null);
  const [skala, ustaw] = useState(1);
  useLayoutEffect(() => {
    const el = ref.current!;
    const zmierz = () => {
      const styl = getComputedStyle(el);
      ustaw(Math.min((el.clientWidth - parseFloat(styl.paddingLeft) - parseFloat(styl.paddingRight)) / SZER_KARTKI, 1));
    };
    zmierz();
    const obserwator = new ResizeObserver(zmierz);
    obserwator.observe(el);
    return () => obserwator.disconnect();
  }, []);
  return [ref, skala];
}

export const pomniejszenie = (skala: number) => ({ style: { zoom: skala }, 'data-pomniejszone': skala < 1 ? '' : undefined });
