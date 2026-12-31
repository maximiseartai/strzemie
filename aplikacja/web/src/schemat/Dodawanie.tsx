/** Puste miejsce nad belką: najechanie pokazuje, gdzie stanie nowa siła, klik ją dodaje. */
import { useRef, useState, type PointerEvent, type RefObject } from 'react';
import { zJednostka } from '../format.ts';
import type { OsX } from '../os-x.ts';
import { useProjekt } from '../stan/projekt.ts';
import { wskazX } from '../stan/widok.ts';
import { PISMO, PLYTKA, szerokoscTekstu } from '../ui/etykiety.ts';
import { PROG_RUCHU } from '../ui/kursor.tsx';
import { magnesy, przyciagnij, przyciaganieDla } from './gest.ts';
import { grot } from './ksztalty.ts';
import css from './schemat.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

interface Props {
  os: OsX;
  svg: RefObject<SVGSVGElement | null>;
  yGora: number;
  trwaGest: () => boolean;
  onDodaj: (x: number) => void;
}

export function Dodawanie({ os, svg, yGora, trwaGest, onDodaj }: Props) {
  const [x, ustawX] = useState<number | null>(null);
  const nacisk = useRef<{ x: number; y: number } | null>(null);

  const miejsce = (e: PointerEvent): number => {
    const px = e.clientX - wymagane(svg.current, 'element strony').getBoundingClientRect().left;
    const pxNaMetr = os.doPx(1) - os.doPx(0);
    const krok = przyciaganieDla(pxNaMetr, e.pointerType === 'touch', e.altKey);
    return Math.min(przyciagnij(os.doX(px), [0], magnesy(useProjekt.getState().projekt, null), krok).x, os.L);
  };

  const tekst = x === null ? '' : `Dodaj siłę, x ${zJednostka(x, 'polozenie')}`;
  const szer = szerokoscTekstu(tekst, PISMO) + 32;
  const px = os.doPx(x ?? 0);
  const srodek = Math.min(Math.max(px, szer / 2 + 2), os.szerokosc - szer / 2 - 2);

  return (
    <g>
      <rect
        className={css.puste} x={0} y={0} width={os.szerokosc} height={yGora}
        onPointerMove={(e) => {
          if (trwaGest() || e.pointerType === 'touch') return;
          e.stopPropagation();
          const nowe = miejsce(e);
          ustawX(nowe);
          wskazX(nowe);
        }}
        onPointerLeave={() => ustawX(null)}
        onPointerDown={(e) => {
          if (e.button === 0) nacisk.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerUp={(e) => {
          const n = nacisk.current;
          nacisk.current = null;
          if (!n || trwaGest() || Math.hypot(e.clientX - n.x, e.clientY - n.y) > PROG_RUCHU * 2) return;
          ustawX(null);
          onDodaj(miejsce(e));
        }}
        onPointerCancel={() => { nacisk.current = null; }}
      />
      {x === null ? null : (
        <g className={css.duch}>
          <line x1={px} x2={px} y1={20} y2={yGora - 8} />
          <path d={grot(px, yGora - 1, 0, 1, 9)} />
          <rect x={srodek - szer / 2} y={3} width={szer} height={PLYTKA.wysokosc} rx={PLYTKA.promien} />
          <path className={css.plus} d={`M${srodek - szer / 2 + 8} 12h8m-4-4v8`} />
          <text x={srodek - szer / 2 + 22} y={16.5}>{tekst}</text>
        </g>
      )}
    </g>
  );
}
