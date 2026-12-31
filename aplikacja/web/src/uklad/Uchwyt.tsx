import type { KeyboardEvent, MouseEvent, PointerEvent, ReactNode } from 'react';
import type { Uklad } from '@strzemie/uklady';
import { obrazJedzie } from '../kamera/ekran.ts';
import { zakonczGestUkladu, zmienUklad } from '../stan/uklad.ts';
import { chwyc, trzymaCos, useWReku } from '../gest/w-reku.ts';
import { gest } from '../ui/gest.ts';
import css from './uchwyt.module.css';

export interface Suwak {
  teraz: number;
  od: number;
  do: number;
  tekst: string;
}

export interface RuchUchwytu<Przed> {
  przed: () => Przed;
  ruch: (przed: Przed, dx: number, dy: number, dokladnie: boolean) => Uklad | null;
  klawisz: (przed: Przed, prawo: number, gora: number, drobno: boolean) => Uklad | null;
  onChwyt?: () => void;
  onStart?: (() => void) | undefined;
  onKoniec?: (odwolany: Przed | null) => void;
}

interface Props<Przed> extends RuchUchwytu<Przed> {
  klucz: string;
  nazwa: string;
  suwak?: Suwak | undefined;
  klasa?: string | undefined;
  onUsun?: () => void;
  onDwuklik?: (() => void) | undefined;
  children: ReactNode;
}

const wykonaj = (nowy: Uklad | null, klucz: string): void => { if (nowy) zmienUklad(() => nowy, klucz); };

const USUWA = new Set(['Delete', 'Backspace']);

const STRZALKI = new Map<string, readonly [number, number]>([['ArrowRight', [1, 0]], ['ArrowLeft', [-1, 0]], ['ArrowUp', [0, 1]], ['ArrowDown', [0, -1]]]);

export function Uchwyt<Przed>({ klucz, nazwa, suwak, klasa, przed, ruch, klawisz, onChwyt, onStart, onKoniec, onUsun, onDwuklik, children }: Props<Przed>) {
  const wRece = useWReku((s) => s.co === klucz);

  const wez = (e: PointerEvent<SVGGElement>) => {
    if (e.button !== 0 || obrazJedzie()) return;
    e.stopPropagation();

    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();

    chwyc(e.nativeEvent, e.currentTarget, klucz, (krok) => {
      const zastane = przed();
      const { clientX, clientY } = e;
      onChwyt?.();
      onStart?.();

      return {
        rusz: (r) => wykonaj(ruch(zastane, r.clientX - clientX, r.clientY - clientY, r.altKey), krok),
        pusc: () => onKoniec?.(null),
        odwolaj: () => onKoniec?.(zastane),
        klawisz: (key) => (onUsun && USUWA.has(key) ? { co: 'zamiast', zrob: onUsun } : 'puszcza'),
      };
    }, { przejmuje: 'od razu', prog: 'zaden' });
  };

  const klawiszem = (e: KeyboardEvent<SVGGElement>) => {
    const kierunek = STRZALKI.get(e.key);
    const usuwa = onUsun && USUWA.has(e.key);

    if ((!kierunek && !usuwa) || e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    e.stopPropagation();

    if (!kierunek) return onUsun?.();
    onStart?.();
    wykonaj(klawisz(przed(), ...kierunek, e.altKey), `strzalki:${klucz}`);
  };

  const dwuklik = onDwuklik && ((e: MouseEvent) => {
    e.stopPropagation();
    onDwuklik();
  });

  return (
    <g
      ref={gest} className={klasa ? `${css.uchwyt} ${klasa}` : css.uchwyt} data-uchwyt={klucz} data-chwycony={wRece || undefined} tabIndex={0} aria-label={nazwa}
      {...(suwak ? { role: 'slider', 'aria-valuenow': suwak.teraz, 'aria-valuemin': suwak.od, 'aria-valuemax': suwak.do, 'aria-valuetext': suwak.tekst } : { role: 'button' })}
      onPointerDown={wez}
      onKeyDown={klawiszem} onBlur={() => { if (!trzymaCos()) zakonczGestUkladu(); }} onDoubleClick={dwuklik}
    >
      {children}
    </g>
  );
}

const PROMIEN_PX = { pole: 18, kolko: 6 } as const;

export const Kolko = ({ x, y }: { x: number; y: number }) => <><circle className={css.pole} cx={x} cy={y} r={PROMIEN_PX.pole} /><circle className={css.kolko} cx={x} cy={y} r={PROMIEN_PX.kolko} /></>;
