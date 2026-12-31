import { useState, type RefObject } from 'react';
import { Copy } from 'lucide-react';
import { Przycisk } from '../ui/index.tsx';
import { wymagane } from '@strzemie/silnik/krotki';

const NAPIS = { gotowe: 'Kopiuj', skopiowane: 'Skopiowano', zaznaczone: 'Zaznaczono, skopiuj' } as const;

const ILE_STOI_NAPIS_MS = 2500;

export function Kopiuj({ tekst, tabela }: { tekst: () => string; tabela: RefObject<HTMLElement | null> }) {
  const [stan, ustawStan] = useState<keyof typeof NAPIS>('gotowe');

  const kopiuj = async () => {
    try {
      await navigator.clipboard.writeText(tekst());
      ustawStan('skopiowane');
    } catch {
      window.getSelection()?.selectAllChildren(wymagane(tabela.current, 'element strony'));
      ustawStan('zaznaczone');
    }

    setTimeout(() => ustawStan('gotowe'), ILE_STOI_NAPIS_MS);
  };

  return <Przycisk znak={Copy} onClick={() => void kopiuj()}><span aria-live="polite">{NAPIS[stan]}</span></Przycisk>;
}
