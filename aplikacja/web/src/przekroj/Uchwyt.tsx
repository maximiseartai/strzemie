/** Rzecz na rysunku, którą się chwyta i przesuwa: siła w rdzeniu i punkt w przekroju. Klawiatura ma te same wartości w polach pod rysunkiem. */
import { useRef, type ReactNode } from 'react';
import css from './uchwyt.module.css';
import { gest } from '../ui/gest.ts';
import { Chwytany } from '../gest/Chwytany.tsx';
import type { Ruch } from '../gest/useCiagniecie.ts';

export function Uchwyt({ x, y, poza = false, co, onPrzesun, zapamietaj, children }: {
  x: number; y: number;
  /** Prawdziwe miejsce leży dalej, niż sięga rysunek. */
  poza?: boolean;
  co: 'sila' | 'punkt';
  onPrzesun: (x: number, y: number, dokladnie: boolean) => void;
  zapamietaj: () => () => void;
  children: ReactNode;
}) {
  /** O ile palec chwycił obok środka. Bez tego punkt skoczyłby pod palec. */
  const chwyt = useRef({ dx: 0, dy: 0 });
  const ruchy = {
    zacznij: (e: React.PointerEvent<SVGGElement>) => {
      e.preventDefault();
      chwyt.current = { dx: x - e.clientX, dy: y - e.clientY };

      return zapamietaj();
    },
    rusz: (e: Ruch) => onPrzesun(e.clientX + chwyt.current.dx, e.clientY + chwyt.current.dy, e.altKey),
  };
  return (
    <Chwytany
      ruchy={ruchy} ref={gest} className={css.uchwyt} data-poza={poza || undefined} data-uchwyt={co} aria-hidden transform={`translate(${x} ${y})`}
    >
      <circle r="16" className={css.pole} data-pomocnicze="" />
      <circle r="8" className={css.kolo} />
      {children}
    </Chwytany>
  );
}
