import type { ReactNode } from 'react';
import { ArrowDown, ArrowDownLeft, ArrowLeft, ArrowRight, ArrowUp, ArrowUpRight } from 'lucide-react';
import type { IdKierunku } from '@strzemie/edycja/uklad';
import { WyborZRysunku, type OpcjaZRysunkiem } from '../dane/WyborZRysunku.tsx';
import { KRESKA } from '../ui/index.tsx';
import type { Znak } from '../ui/znaki.tsx';
import css from './pasek.module.css';

interface ZeZnakiem<T extends string> {
  readonly wartosc: T;
  readonly nazwa: string;
  readonly Znak: Znak;
}

export const zeZnakiem = <T extends string>(lista: readonly ZeZnakiem<T>[]): OpcjaZRysunkiem<T>[] => lista.map(({ wartosc, nazwa, Znak: Z }) => ({ wartosc, nazwa, podpis: nazwa, rysunek: <Z className={css.kafelek} strokeWidth={KRESKA} aria-hidden /> }));

const KIERUNKI: readonly ZeZnakiem<IdKierunku>[] = [
  { wartosc: 'dol', nazwa: 'W dół', Znak: ArrowDown }, { wartosc: 'gora', nazwa: 'W górę', Znak: ArrowUp }, { wartosc: 'prawo', nazwa: 'W prawo', Znak: ArrowRight }, { wartosc: 'lewo', nazwa: 'W lewo', Znak: ArrowLeft },
  { wartosc: 'glab', nazwa: 'W głąb', Znak: ArrowUpRight }, { wartosc: 'przod', nazwa: 'Ku sobie', Znak: ArrowDownLeft },
];

export function KafelkiKierunku({ wartosc, wPrzestrzeni, onZmiana }: { wartosc: IdKierunku | null; wPrzestrzeni: boolean; onZmiana: (k: IdKierunku) => void }) {
  return <WyborZRysunku nazwa="Kierunek" wartosc={wartosc} odRazu={wPrzestrzeni ? 6 : 4} opcje={zeZnakiem(wPrzestrzeni ? KIERUNKI : KIERUNKI.slice(0, 4))} onZmiana={onZmiana} />;
}

export function Grupa({ nazwa, children }: { nazwa: string; children: ReactNode }) {
  return <section className={css.zaznaczone} aria-label={nazwa}><h2>{nazwa}</h2>{children}</section>;
}
