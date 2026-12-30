/** Szerokość i wysokość elementu, px. Rysunki liczą z nich swoją skalę. Element może pojawić się później, na przykład po obróceniu telefonu. */
import { useCallback, useRef, useState } from 'react';

export function useRozmiar<T extends HTMLElement>() {
  const element = useRef<T>(null);
  const [rozmiar, ustaw] = useState({ szer: 0, wys: 0 });
  const ref = useCallback((el: T) => {
    element.current = el;
    const zmierz = () => ustaw((r) => (r.szer === el.clientWidth && r.wys === el.clientHeight ? r : { szer: el.clientWidth, wys: el.clientHeight }));
    zmierz();
    const obserwator = new ResizeObserver(zmierz);
    obserwator.observe(el);
    return () => {
      obserwator.disconnect();
      element.current = null;
    };
  }, []);
  return [ref, rozmiar, element] as const;
}
