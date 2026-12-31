import type { ComponentProps, ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';

import { KRESKA } from './index.tsx';
import type { Znak } from './znaki.tsx';
import css from './przejscia.module.css';

export const Odnosnik = (reszta: Omit<ComponentProps<'button'>, 'className' | 'type'>) => <button type="button" {...reszta} className={css.odnosnik} />;

interface PropsWiersza {
  znak: Znak;
  nazwa: string;
  stan?: ReactNode;
  onClick: () => void;
}

export const WierszPrzejscia = ({ znak: Znak, nazwa, stan, onClick }: PropsWiersza) => (
  <button type="button" className={css.wiersz} onClick={onClick}>
    <Znak strokeWidth={KRESKA} aria-hidden />
    {nazwa}
    {stan ? <span>{stan}</span> : null}
    <ArrowRight size={16} aria-hidden />
  </button>
);
