import { liczySieWTle } from '@strzemie/edycja/rama-po-rysach';
import { belkaZPreta, czekaNaRame, daSieOtworzyc, maPrzykladoweZbrojenie, rygielRamy, wpiszBelke, type Rygiel } from '@strzemie/edycja/rygiel';
import type { Projekt } from '@strzemie/silnik';
import type { Uklad } from '@strzemie/uklady';
import { wstepneRygla } from '../opis/rama/wstepne-rygle.ts';
import { rozdzialWstepny } from '../opis/z-pozycji.ts';
import { oknoNa } from '../stan/kroki.ts';
import { doliczPoprawki, naEkranie } from './poprawki.ts';
import { krokiUkladu, otworzPret, useUklad, type OtwartyPret, type Powrot } from '../stan/uklad.ts';

export type PretRamy = OtwartyPret & Rygiel & { readonly policzDoKonca: Rygiel['policz'] };

const jestRyglem = (u: Uklad, id: string): boolean => u.prety.some((p) => p.id === id && daSieOtworzyc(u, p));

export function otwartyPret(uklad: Uklad, id: string, belka?: Projekt): PretRamy {
  const rygiel = rygielRamy(uklad, id, belka);

  return {
    ...rygiel, policzDoKonca: rygiel.policz, policz: (zmieniona, pokazany) => rygiel.policz(zmieniona, pokazany, naEkranie),
    wTle: { dolicz: (zmieniona) => doliczPoprawki(rygiel.doUkladu(zmieniona)), jestNowsze: (zmieniona, wynik) => czekaNaRame(wynik) && !liczySieWTle(rygiel.doUkladu(zmieniona)) },
    czym: 'belka', element: { id, nr: 0 }, przyklad: maPrzykladoweZbrojenie,
    rozdzialy: () => rozdzialWstepny(wstepneRygla(useUklad.getState().uklad ?? uklad, id)),
  };
}

interface JakOtworzyc {
  readonly wlasne?: (rygiel: PretRamy) => Partial<OtwartyPret>;
  readonly powrot?: Powrot | undefined;
}

export function otworzRygiel(id: string, { wlasne, powrot }: JakOtworzyc = {}): boolean {
  const okno = oknoNa(krokiUkladu, { widok: (u) => (jestRyglem(u, id) ? belkaZPreta(u, id) : null), wpisz: (u, przed, po) => wpiszBelke(u, id, przed, po) });

  const opis = (): OtwartyPret | null => {
    const [{ uklad }, belka] = [useUklad.getState(), okno.widok()];

    if (!uklad || !belka) return null;
    const rygiel = otwartyPret(uklad, id, belka);

    return { ...rygiel, ...wlasne?.(rygiel) };
  };

  return otworzPret({ okno, opis, ...(powrot && { powrot }) });
}
