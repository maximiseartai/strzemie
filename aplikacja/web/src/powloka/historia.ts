/** Czyja to historia: na stronie z dowolnym przekrojem cofa się przekrój, a wszędzie indziej belka albo konstrukcja z prętów. Przycisk i skrót pytają tu, więc zawsze robią to samo. */
import * as przekroj from '../klocki/stan.ts';
import { cofnijNaEkranie, ponowNaEkranie, useMoznaCofnac, useMoznaPonowic } from '../stan/dokument.ts';
import { useWidok } from '../stan/widok.ts';

const dokument = { cofnij: cofnijNaEkranie, ponow: ponowNaEkranie };

export const historia = (): { cofnij: () => void; ponow: () => void } => (useWidok.getState().strona === 'klocki' ? przekroj : dokument);

export function useHistoria(): { cofnij: boolean; ponow: boolean } {
  const klocki = useWidok((s) => s.strona === 'klocki');
  const zKlockow = { cofnij: przekroj.useKlocki((s) => s.przeszlosc.length > 0), ponow: przekroj.useKlocki((s) => s.przyszlosc.length > 0) };
  const zDokumentu = { cofnij: useMoznaCofnac(), ponow: useMoznaPonowic() };
  return klocki ? zKlockow : zDokumentu;
}
