import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import type { Linijka as Zapis } from '@strzemie/metody';
import { Wzor } from '../obliczenia/Wzor.tsx';
import { Przycisk } from '../ui/index.tsx';
import css from './przemieszczenia.module.css';

const ETYKIETY = { gotowe: 'Kopiuj', skopiowane: 'Skopiowane', blad: 'Zaznacz i skopiuj ręcznie' } as const;

export function Linijka({ zapis: { tex, tekst } }: { zapis: Zapis }) {
  const [skopiowany, ustaw] = useState<{ tekst: string; stan: 'skopiowane' | 'blad' } | null>(null);
  const stan = skopiowany?.tekst === tekst ? skopiowany.stan : 'gotowe';

  const kopiuj = () => {
    navigator.clipboard.writeText(tekst).then(() => ustaw({ tekst, stan: 'skopiowane' }), () => ustaw({ tekst, stan: 'blad' }));
  };

  return (
    <div className={css.linijka} role="group" aria-label="To samo w jednym wierszu">
      <Wzor tex={tex} />
      <Przycisk znak={stan === 'skopiowane' ? Check : Copy} onClick={kopiuj}>{ETYKIETY[stan]}</Przycisk>
      {stan === 'blad' ? <p>{tekst}</p> : null}
    </div>
  );
}
