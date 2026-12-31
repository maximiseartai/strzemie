/** Dokąd pojedzie belka, która nie stoi. Jej części kołyszą się powoli, a przy ograniczonym ruchu stoją od razu tam, gdzie by się zatrzymały. */
import { useEffect, useRef } from 'react';
import type { UkladZmienny } from '@strzemie/silnik';
import type { OsX } from '../os-x.ts';
import { KOLYSANIE_MS, useKolysanie, wychylenie } from '../stan/kolysanie.ts';
import css from './schemat.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

/** Najdalsze miejsce belki przesuwa się o tyle, px: do napisów z reakcjami, których przy takiej belce i tak nie ma. */
const NAJDALEJ = 26;
const KLATKI = 24;

export function RuchUkladu({ uklad, os, yGora, yDol, rusza }: { uklad: UkladZmienny; os: OsX; yGora: number; yDol: number; rusza: boolean }) {
  const grupa = useRef<SVGGElement>(null);
  const gra = useKolysanie((s) => s.gra) && rusza;
  const czesci = uklad.ruch.filter((t) => t.przesuniecie !== 0 || t.przyrost !== 0).map((t) => {
    const [x1, x2] = [os.doPx(t.od), os.doPx(t.do)];
    // Mały obrót to w tej skali przesunięcie, które rośnie wzdłuż części, więc obie jej ściany zostają pionowe.
    const nachylenie = (NAJDALEJ * t.przyrost * (t.do - t.od)) / Math.max(x2 - x1, 1);
    const dy = NAJDALEJ * t.przesuniecie - nachylenie * x1;
    /** Położenie przy części `u` pełnego wychylenia. */
    const poza = (u: number) => (uklad.kierunek === 'wzdluz' ? `matrix(1, 0, 0, 1, ${NAJDALEJ * t.przesuniecie * u}, 0)` : `matrix(1, ${nachylenie * u}, 0, 1, 0, ${dy * u})`);
    return { x1, x2, poza };
  });
  const klucz = czesci.map((c) => c.poza(1)).join();
  useEffect(() => {
    const wezly = [...wymagane(grupa.current, 'rysunek układu').querySelectorAll<SVGElement>(':scope > *')];

    if (!gra) {
      wezly.forEach((w, i) => { w.style.transform = wymagane(czesci[i], 'część').poza(1); });
      return;
    }
    // Te same chwile co na bryle, więc oba obrazy kołyszą się w jednym tempie.
    const animacje = wezly.map((w, i) => w.animate(
      Array.from({ length: KLATKI + 1 }, (_, k) => ({ transform: wymagane(czesci[i], 'część').poza(wychylenie((k / KLATKI) * KOLYSANIE_MS)) })), { duration: KOLYSANIE_MS, iterations: Infinity },
    ));
    return () => animacje.forEach((a) => a.cancel());
  }, [klucz, gra]);
  return (
    <g ref={grupa} className={css.ruchUkladu} data-mechanizm="">
      {czesci.map((c, i) => <path key={i} d={`M${c.x1} ${yGora}H${c.x2}V${yDol}H${c.x1}Z`} />)}
    </g>
  );
}
