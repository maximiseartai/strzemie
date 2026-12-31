/** Przejście jednego wykresu w drugi. Zaczyna się od tego, co widać teraz, więc przełącznik da się zawrócić w połowie drogi. */
import { useEffect, useRef, useState } from 'react';
import { element } from '@strzemie/silnik/krotki';

const CZAS_MS = 450;
/** `--ease-in-out` z tokenów, przybliżona wielomianem: to ruch po ekranie, a nie wejście. */
const krzywa = (t: number): number => (t < 0.5 ? 8 * t ** 4 : 1 - 8 * (1 - t) ** 4);

/** Tablica, która płynie do `cel`. Inna długość albo inny `rodzaj` to inny wykres i wtedy zmienia się od razu. */
export function useMorf(cel: readonly number[], rodzaj: string, bezRuchu = false): readonly number[] {
  const [stan, ustaw] = useState({ teraz: cel, rodzaj });
  const biezace = useRef(stan);
  biezace.current = stan;
  useEffect(() => {
    const { teraz: od, rodzaj: poprzedni } = biezace.current;
    if (od === cel) return;
    if (bezRuchu || poprzedni !== rodzaj || od.length !== cel.length || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      ustaw({ teraz: cel, rodzaj });
      return;
    }
    let klatka = 0;
    const start = performance.now();
    const krok = (teraz: number) => {
      const t = Math.min(1, (teraz - start) / CZAS_MS);
      const f = krzywa(t);
      ustaw({ teraz: t === 1 ? cel : od.map((v, i) => v + (element(cel, i) - v) * f), rodzaj });
      if (t < 1) klatka = requestAnimationFrame(krok);
    };
    klatka = requestAnimationFrame(krok);
    return () => cancelAnimationFrame(klatka);
  }, [cel, rodzaj, bezRuchu]);
  // Zanim ruszy efekt, wykres innej belki nie może mieszać się z poprzednim.
  return !bezRuchu && stan.rodzaj === rodzaj && stan.teraz.length === cel.length ? stan.teraz : cel;
}
