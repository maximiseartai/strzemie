/** Rzecz na rysunku, którą się chwyta i przesuwa: siła w rdzeniu i punkt w przekroju. Klawiatura ma te same wartości w polach pod rysunkiem. */
import { useState, type PointerEvent, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { bezPrzewijania } from './dotyk.ts';
import css from './uchwyt.module.css';

export function Uchwyt({ x, y, poza = false, co, onPrzesun, children }: {
  x: number; y: number;
  /** Prawdziwe miejsce leży dalej, niż sięga rysunek. */
  poza?: boolean;
  co: 'sila' | 'punkt';
  onPrzesun: (x: number, y: number, dokladnie: boolean) => void;
  children: ReactNode;
}) {
  /** O ile palec chwycił obok środka. Bez tego punkt skoczyłby pod palec. */
  const [chwyt, ustawChwyt] = useState<{ dx: number; dy: number } | null>(null);
  const chwyc = (e: PointerEvent<SVGGElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    // Pole, w którym ktoś przed chwilą pisał, trzyma swój tekst, dopóki ma fokus, i nie szłoby za ręką.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    ustawChwyt({ dx: x - e.clientX, dy: y - e.clientY });
  };
  const ciagnij = (e: PointerEvent<SVGGElement>) => {
    // Przeglądarka podaje ruch tuż przed narysowaniem klatki, a React domyślnie rysuje dopiero po niej.
    if (chwyt) flushSync(() => onPrzesun(e.clientX + chwyt.dx, e.clientY + chwyt.dy, e.altKey));
  };
  const pusc = (e: PointerEvent<SVGGElement>) => {
    // Przeglądarka łączy szybkie ruchy palca, więc ostatnie położenie bywa dopiero tutaj.
    ciagnij(e);
    ustawChwyt(null);
  };
  return (
    <g
      ref={bezPrzewijania} className={css.uchwyt} data-chwycony={chwyt ? '' : undefined} data-poza={poza || undefined} data-uchwyt={co} aria-hidden transform={`translate(${x} ${y})`}
      onPointerDown={chwyc} onPointerMove={ciagnij} onPointerUp={pusc} onPointerCancel={() => ustawChwyt(null)}
    >
      <circle r="16" className={css.pole} data-pomocnicze="" />
      <circle r="8" className={css.kolo} />
      {children}
    </g>
  );
}
