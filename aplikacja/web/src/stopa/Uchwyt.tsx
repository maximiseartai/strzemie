/** Rzecz na rysunku stopy, którą się chwyta: idzie za ręką jeden do jednego, Esc odwołuje ruch, a strzałki robią to samo z klawiatury. */
import type { KeyboardEvent, PointerEvent, ReactNode } from 'react';
import { flushSync } from 'react-dom';
import type { Uklad } from '@strzemie/uklady';
import { obrazJedzie } from '../kamera/ekran.ts';
import { bezPrzewijania } from '../przekroj/dotyk.ts';
import { odwolajGest, useUklad, useZeStropu, zakonczGestUkladu, zmienUklad } from '../stan/uklad.ts';
import { stanStopy, ustaw, useStopa, type Uchwycone } from './stan.ts';
import css from './rysunek.module.css';

/** Stan z chwili chwycenia. Ruch liczy się zawsze od niego, więc zaokrąglenia się nie zbierają. */
export interface Przed {
  u: Uklad;
  obwod: number | null;
}

interface Props {
  co: Uchwycone;
  /** Dla czytnika, z bieżącą wartością. */
  nazwa: string;
  /** Rzecz, która zmienia jedną liczbę. Bez tego rusza się w dwóch kierunkach. */
  suwak?: { teraz: number; od: number; do: number; tekst: string };
  /** Dokument po przesunięciu o (dx, dy) px. null = zmienia się tylko to, na co patrzymy. */
  ruch: (przed: Przed, dx: number, dy: number, dokladnie: boolean) => Uklad | null;
  /** Strzałki: w prawo i w górę to 1. */
  klawisz: (przed: Przed, prawo: number, gora: number, drobno: boolean) => Uklad | null;
  onStart?: () => void;
  onDwuklik?: () => void;
  children: ReactNode;
}

interface WReku {
  co: Uchwycone;
  klucz: string;
  przed: Przed;
  x: number;
  y: number;
  ruszyl: boolean;
}
let wReku: WReku | null = null;
let nr = 0;
/** Mniejsze drgnięcie to kliknięcie, px. */
const PROG = 2;

function koniec(odwolaj: boolean): void {
  if (!wReku) return;
  const { klucz, przed, ruszyl } = wReku;
  wReku = null;
  if (odwolaj && ruszyl) {
    odwolajGest(klucz);
    ustaw({ obwod: przed.obwod });
  }
  zakonczGestUkladu();
  ustaw({ ciagnie: null });
}
/** Esc w trakcie ruchu przywraca to, co było. Prawda = było co odwołać. */
export function odwolajRuch(): boolean {
  const byl = wReku !== null;
  koniec(true);
  return byl;
}

const przed = (): Przed => ({ u: useUklad.getState().uklad!, obwod: stanStopy().obwod });
const wykonaj = (nowy: Uklad | null, klucz: string): void => { if (nowy) zmienUklad(() => nowy, klucz); };

const STRZALKI: Partial<Record<string, [number, number]>> = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };

export function Uchwyt({ co, nazwa, suwak, ruch, klawisz, onStart, onDwuklik, children }: Props) {
  const wRece = useStopa((s) => s.ciagnie === co);
  const zeStropu = useZeStropu() !== null;
  const chwyc = (e: PointerEvent<SVGGElement>) => {
    if (e.button !== 0 || wReku || obrazJedzie()) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    // Pole, w którym ktoś przed chwilą pisał, trzyma swój tekst, dopóki ma fokus, i nie szłoby za ręką.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    zakonczGestUkladu();
    wReku = { co, klucz: `stopa:${co}:${++nr}`, przed: przed(), x: e.clientX, y: e.clientY, ruszyl: false };
    ustaw({ ciagnie: co });
    onStart?.();
  };
  const ciagnij = (e: PointerEvent<SVGGElement>) => {
    if (wReku?.co !== co) return;
    const [dx, dy] = [e.clientX - wReku.x, e.clientY - wReku.y];
    if (!wReku.ruszyl && Math.hypot(dx, dy) < PROG) return;
    wReku.ruszyl = true;
    const { klucz, przed: p } = wReku;
    // Przeglądarka podaje ruch tuż przed narysowaniem klatki, a React domyślnie rysuje dopiero po niej.
    flushSync(() => wykonaj(ruch(p, dx, dy, e.altKey), klucz));
  };
  const klawiszem = (e: KeyboardEvent<SVGGElement>) => {
    const kierunek = STRZALKI[e.key];
    if (!kierunek || e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    e.stopPropagation();
    onStart?.();
    wykonaj(klawisz(przed(), ...kierunek, e.altKey), `strzalki:${co}`);
  };
  // Siła ze stropu ma właściciela wyżej, więc tutaj jest obrazem, a nie rzeczą do chwycenia.
  if (co === 'sila' && zeStropu) return <g className={css.podana} role="img" aria-label={nazwa}>{children}</g>;
  return (
    <g
      ref={bezPrzewijania} className={css.uchwyt} data-uchwyt={co} data-chwycony={wRece || undefined} tabIndex={0} aria-label={nazwa}
      {...(suwak ? { role: 'slider', 'aria-valuenow': suwak.teraz, 'aria-valuemin': suwak.od, 'aria-valuemax': suwak.do, 'aria-valuetext': suwak.tekst } : { role: 'button' })}
      onPointerDown={chwyc} onPointerMove={ciagnij} onPointerUp={(e) => { ciagnij(e); if (wReku?.co === co) koniec(false); }} onPointerCancel={() => { if (wReku?.co === co) koniec(true); }}
      onKeyDown={klawiszem} onBlur={() => { if (!wReku) zakonczGestUkladu(); }} onDoubleClick={(e) => { if (onDwuklik) { e.stopPropagation(); onDwuklik(); } }}
    >
      {children}
    </g>
  );
}

/** Różowe kółko z większym polem dotyku. */
export const Kolko = ({ x, y }: { x: number; y: number }) => <><circle className={css.pole} cx={x} cy={y} r={18} /><circle className={css.kolko} cx={x} cy={y} r={6} /></>;
