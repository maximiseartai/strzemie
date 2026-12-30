/** Schemat i wykresy na jednej osi x. Szerokość tej kolumny wyznacza oś. */
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { OsXKontekst, utworzOsX } from '../os-x.ts';
import Schemat from '../schemat/index.tsx';
import { wymiarySchematu } from '../schemat/uklad.ts';
import { useProjekt } from '../stan/projekt.ts';
import { useWysokieOkno } from '../ui/kursor.tsx';
import Wykresy from '../wykresy/index.tsx';
import css from './uklad.module.css';

export default function WidokWykresow() {
  const L = useProjekt((s) => s.projekt.belka.dlugosc);
  const kolumna = useRef<HTMLDivElement>(null);
  const [{ szerokosc, wysokosc }, ustaw] = useState({ szerokosc: 1040, wysokosc: 800 });
  const wysokie = useWysokieOkno();
  useLayoutEffect(() => {
    const el = kolumna.current!;
    const okno = el.parentElement!;
    const zmierz = () => ustaw((m) => (m.szerokosc === el.clientWidth && m.wysokosc === okno.clientHeight ? m : { szerokosc: el.clientWidth, wysokosc: okno.clientHeight }));
    zmierz();
    const obserwator = new ResizeObserver(zmierz);
    obserwator.observe(el);
    obserwator.observe(okno);
    return () => obserwator.disconnect();
  }, []);
  const os = useMemo(() => utworzOsX(L, szerokosc), [L, szerokosc]);
  return (
    <div ref={kolumna} className={css.naOsi}>
      <OsXKontekst value={os}>
        <Schemat />
        <Wykresy miejsce={wysokosc - wymiarySchematu(szerokosc, wysokie).wysokosc} />
      </OsXKontekst>
    </div>
  );
}
