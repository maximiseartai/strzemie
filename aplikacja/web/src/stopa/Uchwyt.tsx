/** Rzecz na rysunku stopy, którą się chwyta: idzie za ręką jeden do jednego, Esc odwołuje ruch, a strzałki robią to samo z klawiatury. */
import type { ReactNode } from 'react';
import type { Uklad } from '@strzemie/uklady';
import { useZeStropu } from '../stan/uklad.ts';
import { Uchwyt as UchwytUkladu, type RuchUchwytu, type Suwak } from '../uklad/Uchwyt.tsx';
import { stanStopy, ustaw, type Uchwycone } from './stan.ts';
import css from './rysunek.module.css';
import { otwartaRama } from './podstawa.ts';

export { Kolko, odwolajRuch } from '../uklad/Uchwyt.tsx';

/** Stan z chwili chwycenia. Ruch liczy się zawsze od niego, więc zaokrąglenia się nie zbierają. */
export interface Przed {
  u: Uklad;
  obwod: number | null;
}

interface Props extends Omit<RuchUchwytu<Przed>, 'przed' | 'onChwyt' | 'onKoniec'> {
  co: Uchwycone;
  /** Dla czytnika, z bieżącą wartością. */
  nazwa: string;
  /** Rzecz, która zmienia jedną liczbę. Bez tego rusza się w dwóch kierunkach. */
  suwak?: Suwak;
  onDwuklik?: () => void;
  children: ReactNode;
}

const przed = (): Przed => ({ u: otwartaRama(), obwod: stanStopy().obwod });

function pusc(odwolany: Przed | null): void {
  ustaw({ ciagnie: null, ...(odwolany && { obwod: odwolany.obwod }) });
}

export function Uchwyt({ co, nazwa, children, ...reszta }: Props) {
  const zeStropu = useZeStropu() !== null;

  // Siła ze stropu ma właściciela wyżej, więc tutaj jest obrazem, a nie rzeczą do chwycenia.
  if (co === 'sila' && zeStropu) return <g className={css.podana} role="img" aria-label={nazwa}>{children}</g>;

  return <UchwytUkladu {...reszta} klucz={co} nazwa={nazwa} klasa={css.uchwyt} przed={przed} onChwyt={() => ustaw({ ciagnie: co })} onKoniec={pusc}>{children}</UchwytUkladu>;
}
