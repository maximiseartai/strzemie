/** Szerokość elementu w pikselach. Rysunki SVG liczą z niej miejsce na podpisy. */
import { useLayoutEffect, useRef, useState } from 'react';

export function useSzerokosc(poczatkowa: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [szerokosc, ustaw] = useState(poczatkowa);
  useLayoutEffect(() => {
    const el = ref.current!;
    // Ukryty panel ma szerokość zero. Zostajemy wtedy przy ostatniej prawdziwej.
    const zmierz = () => ustaw((poprzednia) => el.clientWidth || poprzednia);
    zmierz();
    const obserwator = new ResizeObserver(zmierz);
    obserwator.observe(el);
    return () => obserwator.disconnect();
  }, []);
  return [ref, szerokosc] as const;
}
