import type { ZmianaAgenta } from '@strzemie/silnik';
import { zdanieAgenta } from '@strzemie/edycja/slad';
import { Kawalki, type Sekcja } from './Strony.tsx';

export function sekcjaAgenta(zmiany: readonly ZmianaAgenta[] | undefined): Sekcja[] {
  const zdanie = zdanieAgenta(zmiany);

  return zdanie ? [{ klucz: 'agent', tytul: 'Użycie sztucznej inteligencji', tresc: <Kawalki><p>{zdanie}</p></Kawalki> }] : [];
}
