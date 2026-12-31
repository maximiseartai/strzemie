import type { ComponentProps } from 'react';
import type { Sprawdzenie } from '@strzemie/silnik';
import { ArrowRight } from 'lucide-react';

import { wykorzystanie } from '../format.ts';
import { nazwaOceny } from './werdykt.ts';
import css from './odpowiedz.module.css';

interface Props extends Omit<ComponentProps<'button'>, 'className' | 'type' | 'children'> {
  s: Sprawdzenie;
  stan: string;
}

export function WierszWarunku({ s, stan, ...reszta }: Props) {
  const wypelnienie = Math.min(Math.max(Number.isFinite(s.wytezenie) ? s.wytezenie : 1, 0), 1);

  return (
    <button type="button" data-stan={stan} {...reszta}>
      <span>{s.nazwa}</span>
      <span className={css.procent}>{wykorzystanie(s.wytezenie)}<span className="tylko-czytnik">, {nazwaOceny(s)}</span></span>
      <ArrowRight size={16} aria-hidden />
      <span className={css.miara}><span style={{ transform: `scaleX(${wypelnienie})` }} /></span>
    </button>
  );
}
