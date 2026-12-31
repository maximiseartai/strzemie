import { useState, type ReactNode } from 'react';
import { Collapsible } from '@base-ui/react/collapsible';
import { ChevronDown } from 'lucide-react';
import { KRESKA } from '../ui/index.tsx';
import type { Znak } from '../ui/znaki.tsx';
import css from './obliczenia.module.css';

export function Zwiniete({ nazwa, znak: ZnakCzesci, wynik, pokaz = false, children }: { nazwa: string; znak?: Znak; wynik?: string; pokaz?: boolean; children: ReactNode }) {
  const [chce, ustaw] = useState<boolean | null>(null);

  return (
    <Collapsible.Root className={css.pozycja} open={chce ?? pokaz} onOpenChange={ustaw}>
      <h4>
        <Collapsible.Trigger className={css.czesc}>
          {ZnakCzesci ? <ZnakCzesci strokeWidth={KRESKA} /> : null}<span className={css.nazwa}>{nazwa}</span>
          {wynik ? <span className={css.porownanie}>{wynik}</span> : null}
          <ChevronDown size={16} className={css.strzalka} aria-hidden />
        </Collapsible.Trigger>
      </h4>
      <Collapsible.Panel className={css.rozwiniecie}>{children}</Collapsible.Panel>
    </Collapsible.Root>
  );
}
