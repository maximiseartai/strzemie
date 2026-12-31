import { useState, type RefObject } from 'react';
import { FileText } from 'lucide-react';
import { powiadom } from '../api/powiadomienia.tsx';
import { Wydanie } from '../druk/wydanie.ts';
import type { Sekcja } from '../notka/Strony.tsx';
import { Przycisk } from '../ui/index.tsx';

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
    if (!miara.current) return;
    ustaw(true);

    try {
      await Wydanie.zrob(miara.current, async (wydanie) => {
        const { pobierzDoWorda } = await import('./index.ts');
        await pobierzDoWorda({ nazwa, norma, wydanie, odNowejStrony: sekcje.map((s) => s.odNowejStrony ?? false) });
      });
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
