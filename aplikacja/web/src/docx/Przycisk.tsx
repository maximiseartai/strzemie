import { useState, type RefObject } from 'react';
import { FileText } from 'lucide-react';
import { powiadom } from '../api/powiadomienia.tsx';
import type { Sekcja } from '../notka/Strony.tsx';
import { Przycisk } from '../ui/index.tsx';
import { wymagane } from '@strzemie/silnik/krotki';

interface Props {
  readonly miara: RefObject<HTMLDivElement | null>;
  readonly sekcje: readonly Sekcja[];
  readonly nazwa: string;
  readonly norma: string;
  readonly gotowy: boolean;
}

export function PrzyciskWorda({ miara, sekcje, nazwa, norma, gotowy }: Props) {
  const [zapisuje, ustaw] = useState(false);

  const zapisz = async (): Promise<void> => {
    const elementy = miara.current?.children;

    if (!elementy) return;
    ustaw(true);

    try {
      const { pobierzDoWorda } = await import('./index.ts');
      await pobierzDoWorda({ nazwa, norma, sekcje: sekcje.map((s, i) => ({ element: wymagane(elementy[i], 'element'), odNowejStrony: s.odNowejStrony ?? false })) });
    } catch {
      powiadom({ tytul: 'Plik Worda nie powstał', opis: 'Spróbuj jeszcze raz albo zapisz opis do PDF przyciskiem Drukuj.' });
    } finally {
      ustaw(false);
    }
  };

  return (
    <Przycisk znak={FileText} aria-label={zapisuje ? 'Zapisuję plik Worda' : 'Word, pobierz plik'} aria-busy={zapisuje} disabled={zapisuje || !gotowy} onClick={() => void zapisz()}>
      {zapisuje ? 'Zapisuję' : 'Word'}
    </Przycisk>
  );
}
