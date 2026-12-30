/** Co porównujemy. Porównanie działa na dwóch dowolnych belkach, a kształt przekroju to tylko jeden ze sposobów, żeby je dostać. */
import { create } from 'zustand';
import { idKsztaltu, zPrzekrojem, type IdKsztaltu, type Projekt } from '@strzemie/silnik';
import { NAZWA_KSZTALTU, nowyKsztalt, pochodzenie } from '../przekroj/ksztalt.ts';
import { useProjekt } from '../stan/projekt.ts';

/** `ksztalt`: ta belka obok tej samej belki z innym przekrojem. `zmiana`: belka po otwarciu obok obecnej. */
export type Tryb = 'ksztalt' | 'zmiana';

interface StanPorownania {
  tryb: Tryb | null;
  ksztalt: IdKsztaltu;
}

export const usePorownanie = create<StanPorownania>(() => ({ tryb: null, ksztalt: 'teowy' }));

/** Zaczyna od kształtu, z którego użytkownik właśnie przyszedł, bo z nim najpewniej chce porównać obecny. */
export function otworzPorownanie(tryb: Tryb): void {
  const { przekroj } = useProjekt.getState().projekt;
  const obecny = idKsztaltu(przekroj);
  const wzor = pochodzenie(przekroj)?.wzor;
  const poprzedni = wzor && idKsztaltu(wzor) !== obecny ? idKsztaltu(wzor) : null;
  usePorownanie.setState({ tryb, ksztalt: poprzedni ?? (obecny === 'teowy' ? 'prostokat' : 'teowy') });
}

export const zamknijPorownanie = (): void => usePorownanie.setState({ tryb: null });

export interface Strona {
  projekt: Projekt;
  /** Krótka nazwa nad rysunkiem. */
  nazwa: string;
  /** Podmiot zdania z wnioskiem. */
  podmiot: string;
}

/** Pierwsza strona jest punktem odniesienia, druga tym, o co pyta użytkownik. */
export interface Para {
  a: Strona;
  b: Strona;
  /** Dlaczego ilość betonu nie jest równa, chociaż miała być. */
  komunikat: string | null;
}

export function paraKsztaltow(projekt: Projekt, ksztalt: IdKsztaltu): Para {
  const przekroj = nowyKsztalt(projekt.przekroj, ksztalt);
  return {
    a: { projekt, nazwa: 'Teraz', podmiot: 'Obecna belka' },
    b: { projekt: zPrzekrojem(projekt, przekroj), nazwa: NAZWA_KSZTALTU[ksztalt], podmiot: NAZWA_KSZTALTU[ksztalt] },
    komunikat: pochodzenie(przekroj)?.komunikat ?? null,
  };
}

export const paraZmian = (przed: Projekt, po: Projekt): Para => ({
  a: { projekt: przed, nazwa: 'Przed zmianami', podmiot: 'Belka przed zmianami' },
  b: { projekt: po, nazwa: 'Teraz', podmiot: 'Belka po zmianach' },
  komunikat: null,
});
