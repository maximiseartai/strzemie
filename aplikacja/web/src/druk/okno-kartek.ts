import { powiadom } from '../api/powiadomienia.tsx';
import { naZmianeDokumentu } from '../stan/dokument.ts';
import { useWidok } from '../stan/widok.ts';
import { wydruk } from '../stan/wydruk.ts';

export const zamknijKartki = (): void => useWidok.setState({ notka: false });

export function otworzKartki(): void {
  if (useWidok.getState().strona === 'nowa') powiadom({ tytul: 'Najpierw wybierz, co chcesz policzyć' });
  else if (wydruk() === null) powiadom({ tytul: 'Najpierw coś narysuj' });
  else useWidok.setState({ notka: true });
}

naZmianeDokumentu(() => {
  if (!useWidok.getState().notka || wydruk() !== null) return;
  zamknijKartki();
  powiadom({ tytul: 'Zamknięto podgląd', opis: 'Rysunek jest pusty, więc nie ma czego drukować.' });
});
