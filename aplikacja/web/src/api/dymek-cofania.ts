import { cofnijNaEkranie, dokument, naZmianeDokumentu } from '../stan/dokument.ts';
import { powiadom } from './powiadomienia.tsx';

export function powiedzOZmianie(tytul: string): void {
  const { tresc: po } = dokument();
  const { bezPrzycisku } = powiadom({ tytul, przycisk: 'Cofnij', onPrzycisk: cofnijNaEkranie, onZamknij: () => przestan() });

  const przestan = naZmianeDokumentu(() => {
    if (dokument().tresc === po) return;
    przestan();
    bezPrzycisku();
  });
}
