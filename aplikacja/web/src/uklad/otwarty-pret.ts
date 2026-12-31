import { maPrzykladoweZbrojenie, rygielRamy, type Rygiel } from '@strzemie/edycja/rygiel';
import type { Uklad } from '@strzemie/uklady';
import { PRACA_W_BELCE, zakonczPraceWBelce, zmienUklad, type OtwartyPret } from '../stan/uklad.ts';

export type PretRamy = OtwartyPret & Rygiel;

export function otwartyPret(uklad: Uklad, id: string): PretRamy {
  const rygiel = rygielRamy(uklad, id);

  return {
    ...rygiel, element: { id, nr: 0 }, zamknij: zakonczPraceWBelce, przyklad: maPrzykladoweZbrojenie,
    przyjmij: (belka) => {
      const nowy = rygiel.doUkladu(belka);
      zmienUklad(() => nowy, PRACA_W_BELCE);
      const zSilami = rygiel.zUkladu(nowy);

      return JSON.stringify(zSilami.obciazenia) === JSON.stringify(belka.obciazenia) ? belka : zSilami;
    },
  };
}
