/**
 * Pożar belki, na którą działa też siła w bok albo wzdłuż. Metody normy, które mamy, dotyczą zginania w pionie, więc liczymy tylko tę część
 * obciążenia i mówimy o tym w każdym miejscu, w którym widać wynik. Wymaganie nigdy nie wygląda wtedy na zwyczajnie spełnione.
 */
import type { Model } from '../model.ts';
import { nosnosciWzdluz } from '../sgn/index.ts';
import type { Przypadek } from '../statyka/belka.ts';
import { obwiedniaSgn } from '../statyka/kombinacje.ts';
import type { SprawdzenieZeZrodlem } from '../normy.ts';
import type { Krok, Nosnosci, Obwiednia } from '../wyniki.ts';
import { analizaPozarowa, sladPozaru, type AnalizaPozarowa, type IdSprawdzeniaPozaru } from './index.ts';
import type { UstawieniaPozaru } from './ustawienia.ts';

const POMINIETE = 'Pożar liczy tylko obciążenie w pionie. Siły w bok i wzdłuż belki nie uwzględnia, więc prawdziwy czas jest krótszy.';

interface Zimna {
  przypadki: readonly Przypadek[];
  sgn: Obwiednia;
  nosnosci: Nosnosci;
}

/** Ta sama belka, ale tylko z tym, co zgina ją w pionie. */
function wPionie(model: Model, przypadki: readonly Przypadek[]): { model: Model; zimna: { przypadki: Przypadek[]; sgn: Obwiednia; nosnosci: Nosnosci } } {
  const plaski: Model = { ...model, przestrzen: null };
  const pionowe = przypadki.map((p): Przypadek => ({ ...p, sily: { M: p.sily.M, V: p.sily.V, T: p.sily.T }, ugiecieBok: null }));
  const sgn = obwiedniaSgn(plaski, pionowe);
  return { model: plaski, zimna: { przypadki: pionowe, sgn, nosnosci: nosnosciWzdluz(plaski, sgn).nosnosci } };
}

const zZastrzezeniem = (s: SprawdzenieZeZrodlem): SprawdzenieZeZrodlem => ({
  ...s, opis: `${s.opis} ${POMINIETE}`, ...(s.status === 'spelnione' && { status: 'blisko' as const }),
});

/** To samo co `analizaPozarowa`. Zwykła belka przechodzi bez zmian. */
export function pozarBelki(model: Model, zimna: Zimna, ustawienia: UstawieniaPozaru): AnalizaPozarowa {
  if (!model.przestrzen) return analizaPozarowa(model, { ...zimna, przypadki: [...zimna.przypadki] }, ustawienia);
  const p = wPionie(model, zimna.przypadki);
  const a = analizaPozarowa(p.model, p.zimna, ustawienia);
  return {
    ...a, zdanie: `${a.zdanie} ${POMINIETE}`, sprawdzenia: a.sprawdzenia.map(zZastrzezeniem),
    uwagi: [{ poziom: 'ostrzezenie', pole: 'pozar', tresc: POMINIETE }, ...a.uwagi],
  };
}

export function sladPozaruBelki(model: Model, zimna: Zimna, ustawienia: UstawieniaPozaru, id: IdSprawdzeniaPozaru): Krok[] {
  if (!model.przestrzen) return sladPozaru(model, { ...zimna, przypadki: [...zimna.przypadki] }, ustawienia, id);
  const p = wPionie(model, zimna.przypadki);
  return sladPozaru(p.model, p.zimna, ustawienia, id);
}
