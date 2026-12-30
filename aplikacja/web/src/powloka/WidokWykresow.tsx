/** Schemat i wykresy na jednej osi x. Szerokość tej kolumny wyznacza oś. */
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { OsXKontekst, utworzOsX } from '../os-x.ts';
import Schemat from '../schemat/index.tsx';
import { useProjekt } from '../stan/projekt.ts';
import Wykresy from '../wykresy/index.tsx';
import css from './uklad.module.css';

export default function WidokWykresow() {
  const L = useProjekt((s) => s.projekt.belka.dlugosc);
  const kolumna = useRef<HTMLDivElement>(null);
  const [szerokosc, ustawSzerokosc] = useState(1100);
  useLayoutEffect(() => {
    const el = kolumna.current!;
    const zmierz = () => ustawSzerokosc(el.clientWidth);
    zmierz();
    const obserwator = new ResizeObserver(zmierz);
    obserwator.observe(el);
    return () => obserwator.disconnect();
  }, []);
  const os = useMemo(() => utworzOsX(L, szerokosc), [L, szerokosc]);
  return (
    <div ref={kolumna} className={css.naOsi}>
      <OsXKontekst value={os}>
        <Schemat />
        <Wykresy />
      </OsXKontekst>
    </div>
  );
}
