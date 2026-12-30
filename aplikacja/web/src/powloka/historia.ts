/** Czyja to historia: na stronie z dowolnym przekrojem cofa się przekrój, a wszędzie indziej belka. Przycisk i skrót pytają tu, więc zawsze robią to samo. */
import * as przekroj from '../klocki/stan.ts';
import * as belka from '../stan/projekt.ts';
import { useWidok } from '../stan/widok.ts';

const naKlockach = (): boolean => useWidok.getState().strona === 'klocki';

export const historia = (): { cofnij: () => void; ponow: () => void } => (naKlockach() ? przekroj : belka);

export function useHistoria(): { cofnij: boolean; ponow: boolean } {
  const klocki = useWidok((s) => s.strona === 'klocki');
  const zKlockow = [przekroj.useKlocki((s) => s.przeszlosc.length > 0), przekroj.useKlocki((s) => s.przyszlosc.length > 0)] as const;
  const zBelki = [belka.useProjekt((s) => s.przeszlosc.length > 0), belka.useProjekt((s) => s.przyszlosc.length > 0)] as const;
  const [cofnij, ponow] = klocki ? zKlockow : zBelki;
  return { cofnij, ponow };
}
