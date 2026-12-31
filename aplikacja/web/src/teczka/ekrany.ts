/**
 * Jedyne miejsce, w którym strop zna ekrany słupa i stopy. Układ dla obu składa `pakiety/strop`, ten sam, z którego liczą się sprawdzenia w tle,
 * dlatego lista w stropie i ekran elementu zawsze podają tę samą liczbę.
 */
import { slupZUkladu, stopaZUkladu, ukladSlupa, ukladStopy, type Element, type SilySztuki, type Teczka } from '@strzemie/strop';
import type { Uklad } from '@strzemie/uklady';
import { ID_SLUPA, przykladoweZbrojenie, zSlupem } from '@strzemie/edycja/slup';

export type SlupAlboStopa = Extract<Element, { rodzaj: 'slup' | 'stopa' }>;

/** Układ z siłami jednej sztuki. Od niego ekran zaczyna, a po każdej zmianie bierze z niego nowe siły. */
export const ukladElementu = (t: Teczka, e: SlupAlboStopa, sily: SilySztuki): Uklad => (e.rodzaj === 'slup' ? ukladSlupa(t, sily, przykladoweZbrojenie(e.slup.przekroj)) : ukladStopy(t, sily));

/** Element po zmianach z ekranu. Ten sam obiekt = nikt niczego nie zmienił. */
export function poZmianachUkladu(e: SlupAlboStopa, poczatek: Uklad, po: Uklad): SlupAlboStopa {
  if (e.rodzaj === 'stopa') {
    const stopa = stopaZUkladu(e.stopa, poczatek, po);
    return stopa === e.stopa ? e : { ...e, stopa };
  }
  const slup = slupZUkladu(e.slup, poczatek, po, e.slup.zbrojenie !== undefined || !zSlupem(po, ID_SLUPA).przyklad);
  return slup === e.slup ? e : { ...e, slup };
}
