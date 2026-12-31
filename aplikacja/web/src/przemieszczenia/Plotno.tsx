/** Rysunek układu w pudełku, które zna swoją szerokość. Wszystkie rysunki na tym ekranie mają te same marginesy na opis. */
import { useEffect, useLayoutEffect, useMemo, type ReactNode, type Ref } from 'react';
import type { Uklad } from '@strzemie/uklady';
import { useSzerokosc } from '../przekroj/szerokosc.ts';
import { gestWBok } from '../ui/gest.ts';
import { dopasuj, type Margines, type Rzut } from './rysunek/index.ts';
import { rozsunNapisy } from './rysunek/rozsun-napisy.ts';
import css from './przemieszczenia.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

export const jestBelka = (uklad: Uklad): boolean => uklad.wezly.every((w) => Math.abs(w.y - wymagane(uklad.wezly[0], 'węzeł').y) < 1e-6);

/** Wysokość, w której układ mieści się bez pustego pasa pod nim i nad nim. */
export function wysokoscRysunku(uklad: Uklad, szer: number, m: Margines, najwyzej: number): number {
  const [xs, ys] = [uklad.wezly.map((w) => w.x), uklad.wezly.map((w) => w.y)];
  const [dx, dy] = [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
  return Math.min(najwyzej, m.gora + m.dol + (dy * Math.max(szer - m.lewo - m.prawo, 1)) / Math.max(dx, 0.1), m.gora + m.dol + dy * 150);
}

interface Props {
  uklad: Uklad;
  margines: Margines;
  najwyzej: number;
  /** Nazwa dla czytnika. */
  opis: string;
  children: (rzut: Rzut, wymiary: { szer: number; wys: number }) => ReactNode;
  /** To, co leży nad rysunkiem, na przykład przyciski. */
  nad?: (rzut: Rzut, wymiary: { szer: number; wys: number }) => ReactNode;
  svg?: React.SVGProps<SVGSVGElement> & Readonly<Record<`data-${string}`, string | boolean | undefined>>;
  ref?: Ref<SVGSVGElement>;
  poczatkowa?: number;
}

export function Plotno({ uklad, margines, najwyzej, opis, children, nad, svg, ref, poczatkowa = 640 }: Props) {
  const [podlacz, szer, ramka] = useSzerokosc(poczatkowa);
  const { gora, prawo, dol, lewo } = margines;
  useEffect(() => gestWBok(ramka.current), [ramka]);
  useLayoutEffect(() => rozsunNapisy(wymagane(ramka.current, 'ramka rysunku')));
  const wys = wysokoscRysunku(uklad, szer, margines, najwyzej);
  const rzut = useMemo(() => dopasuj(uklad.wezly, { szer, wys, margines: { gora, prawo, dol, lewo } }), [uklad.wezly, szer, wys, gora, prawo, dol, lewo]);
  return (
    <div ref={podlacz} className={css.plotno} data-rysunek="">
      <svg ref={ref} width={szer} height={wys} role="group" aria-label={opis} {...svg}>{children(rzut, { szer, wys })}</svg>
      {nad?.(rzut, { szer, wys })}
    </div>
  );
}
