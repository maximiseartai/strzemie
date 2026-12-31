import type { KeyboardEvent, MouseEvent, PointerEvent, ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { create } from 'zustand';
import type { Uklad } from '@strzemie/uklady';
import { obrazJedzie } from '../kamera/ekran.ts';
import { odwolajGest, zakonczGestUkladu, zmienUklad } from '../stan/uklad.ts';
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

interface WReku {
  klucz: string;
  gest: string;
  x: number;
  y: number;
  ruszyl: boolean;
  przesun: (dx: number, dy: number, dokladnie: boolean) => Uklad | null;
  pusc: (odwolaj: boolean) => void;
}

const useWReku = create<{ klucz: string | null }>(() => ({ klucz: null }));

let wReku: WReku | null = null;

let numer = 0;

const DRGNIECIE_PX = 2;

function koniec(odwolaj: boolean): void {
  if (!wReku) return;
  const { gest: klucz, ruszyl, pusc } = wReku;
  wReku = null;

  if (odwolaj && ruszyl) odwolajGest(klucz);
  zakonczGestUkladu();
  pusc(odwolaj && ruszyl);
  useWReku.setState({ klucz: null });
}

export function odwolajRuch(): boolean {
  const byl = wReku !== null;
  koniec(true);

  return byl;
}

const wykonaj = (nowy: Uklad | null, klucz: string): void => { if (nowy) zmienUklad(() => nowy, klucz); };

const STRZALKI = new Map<string, readonly [number, number]>([['ArrowRight', [1, 0]], ['ArrowLeft', [-1, 0]], ['ArrowUp', [0, 1]], ['ArrowDown', [0, -1]]]);

export function Uchwyt<Przed>({ klucz, nazwa, suwak, klasa, przed, ruch, klawisz, onChwyt, onStart, onKoniec, onUsun, onDwuklik, children }: Props<Przed>) {
  const wRece = useWReku((s) => s.klucz === klucz);

  const chwyc = (e: PointerEvent<SVGGElement>) => {
    if (e.button !== 0 || wReku || obrazJedzie()) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);

    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    zakonczGestUkladu();
    numer++;
    const zastane = przed();
    wReku = { klucz, gest: `${klucz}:${numer}`, x: e.clientX, y: e.clientY, ruszyl: false, przesun: (dx, dy, dokladnie) => ruch(zastane, dx, dy, dokladnie), pusc: (odwolany) => onKoniec?.(odwolany ? zastane : null) };
    useWReku.setState({ klucz });
    onChwyt?.();
    onStart?.();
  };

  const ciagnij = (e: PointerEvent<SVGGElement>) => {
    if (wReku?.klucz !== klucz) return;
    const [dx, dy] = [e.clientX - wReku.x, e.clientY - wReku.y];

    if (!wReku.ruszyl && Math.hypot(dx, dy) < DRGNIECIE_PX) return;
    wReku.ruszyl = true;
    const { gest: teraz, przesun } = wReku;
    flushSync(() => wykonaj(przesun(dx, dy, e.altKey), teraz));
  };

  const klawiszem = (e: KeyboardEvent<SVGGElement>) => {
    const kierunek = STRZALKI.get(e.key);
    const usuwa = onUsun && (e.key === 'Delete' || e.key === 'Backspace');

    if ((!kierunek && !usuwa) || e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    e.stopPropagation();

    if (!kierunek) return onUsun?.();
    onStart?.();
    wykonaj(klawisz(przed(), ...kierunek, e.altKey), `strzalki:${klucz}`);
  };

  const pusc = (odwolaj: boolean): void => { if (wReku?.klucz === klucz) koniec(odwolaj); };

  const puszczony = (e: PointerEvent<SVGGElement>) => {
    ciagnij(e);
    pusc(false);
  };

  const dwuklik = onDwuklik && ((e: MouseEvent) => {
    e.stopPropagation();
    onDwuklik();
  });

  return (
    <g
      ref={gest} className={klasa ? `${css.uchwyt} ${klasa}` : css.uchwyt} data-uchwyt={klucz} data-chwycony={wRece || undefined} tabIndex={0} aria-label={nazwa}
      {...(suwak ? { role: 'slider', 'aria-valuenow': suwak.teraz, 'aria-valuemin': suwak.od, 'aria-valuemax': suwak.do, 'aria-valuetext': suwak.tekst } : { role: 'button' })}
      onPointerDown={chwyc} onPointerMove={ciagnij} onPointerUp={puszczony} onPointerCancel={() => pusc(true)}
      onKeyDown={klawiszem} onBlur={() => { if (!wReku) zakonczGestUkladu(); }} onDoubleClick={dwuklik}
    >
      {children}
    </g>
  );
}

const PROMIEN_PX = { pole: 18, kolko: 6 } as const;

export const Kolko = ({ x, y }: { x: number; y: number }) => <><circle className={css.pole} cx={x} cy={y} r={PROMIEN_PX.pole} /><circle className={css.kolko} cx={x} cy={y} r={PROMIEN_PX.kolko} /></>;
