import type { Uklad } from '@strzemie/uklady';
import type { ObciazenieOd } from '@strzemie/metody';
import { PoleLiczbowe } from '../ui/index.tsx';
import type { Zmien } from './Dane.tsx';
import { polaObciazenia } from './pola-obciazenia.ts';
import { zakonczZmiane } from './stan.ts';
import { podmienObciazenie } from './zadania.ts';

export function PolaObciazen({ obciazenia, uklad, zmien }: { obciazenia: readonly ObciazenieOd<'sily' | 'temperatura'>[]; uklad: Uklad; zmien: Zmien }) {
  return obciazenia.flatMap((o) => polaObciazenia(o, uklad).map((pole) => (
    <PoleLiczbowe
      key={pole.klucz} etykieta={pole.nazwa} jednostka={pole.jednostka} wartosc={pole.wartosc} krok={1} miejsca={3}
      onZmiana={(wartosc) => zmien((z) => podmienObciazenie(z, pole.zmien(wartosc)), pole.klucz)} onKoniec={zakonczZmiane}
    />
  )));
}
