import { liczySieWTle } from '@strzemie/edycja/rama-po-rysach';
import { czekaNaRame, daSieOtworzyc, maPrzykladoweZbrojenie, rygielRamy, type Rygiel } from '@strzemie/edycja/rygiel';
import type { Uklad } from '@strzemie/uklady';
import { wstepneRygla } from '../opis/rama/wstepne-rygle.ts';
import { rozdzialWstepny } from '../opis/z-pozycji.ts';
import { doliczPoprawki, naEkranie } from './poprawki.ts';
import { otworzPret, PRACA_W_BELCE, useUklad, zakonczPraceWBelce, zmienUklad, type OtwartyPret } from '../stan/uklad.ts';

export type PretRamy = OtwartyPret & Rygiel & { readonly policzDoKonca: Rygiel['policz'] };

export function otwartyPret(uklad: Uklad, id: string): PretRamy {
  const rygiel = rygielRamy(uklad, id);

  return {
    ...rygiel, policzDoKonca: rygiel.policz, policz: (belka, pokazany) => rygiel.policz(belka, pokazany, naEkranie),
    wTle: { dolicz: (belka) => doliczPoprawki(rygiel.doUkladu(belka)), jestNowsze: (belka, wynik) => czekaNaRame(wynik) && !liczySieWTle(rygiel.doUkladu(belka)) },
    czym: 'belka', element: { id, nr: 0 }, zamknij: zakonczPraceWBelce, przyklad: maPrzykladoweZbrojenie,
    rozdzialy: () => rozdzialWstepny(wstepneRygla(useUklad.getState().uklad ?? uklad, id)),
    otworzPonownie: () => {
      const { uklad: teraz } = useUklad.getState();

      if (teraz?.prety.some((p) => p.id === id && daSieOtworzyc(teraz, p))) otworzPret(otwartyPret(teraz, id));
    },
    przyjmij: (belka) => {
      const nowy = rygiel.doUkladu(belka);
      zmienUklad(() => nowy, PRACA_W_BELCE);
      const zSilami = rygiel.zUkladu(nowy);

      return JSON.stringify(zSilami.obciazenia) === JSON.stringify(belka.obciazenia) ? belka : zSilami;
    },
  };
}
