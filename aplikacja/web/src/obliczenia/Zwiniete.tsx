import { useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { useWidok } from '../stan/widok.ts';
import { KRESKA } from '../ui/index.tsx';
import type { Znak } from '../ui/znaki.tsx';
import { Zwijane } from '../ui/Zwijane.tsx';
import css from './obliczenia.module.css';

export function Zwiniete({ nazwa, znak: ZnakCzesci, wynik, pokaz = false, miejsce = nazwa, children }: { nazwa: string; znak?: Znak; wynik?: string; pokaz?: boolean; miejsce?: string; children: ReactNode }) {
  const [chce, ustaw] = useState<boolean | null>(null);
  const wskazany = useWidok((s) => s.sprawdzenie === miejsce);

  return (
    <Zwijane.Calosc className={css.pozycja} data-sprawdzenie={miejsce} open={chce ?? (pokaz || wskazany)} onOpenChange={ustaw}>
      <h4>
        <Zwijane.Naglowek className={css.czesc}>
          {ZnakCzesci ? <ZnakCzesci strokeWidth={KRESKA} /> : null}<span className={css.nazwa}>{nazwa}</span>
          {wynik ? <span className={css.porownanie}>{wynik}</span> : null}
          <ChevronDown size={16} className={css.strzalka} aria-hidden />
        </Zwijane.Naglowek>
      </h4>
      <Zwijane.Tresc className={css.rozwiniecie}>{children}</Zwijane.Tresc>
    </Zwijane.Calosc>
  );
}
