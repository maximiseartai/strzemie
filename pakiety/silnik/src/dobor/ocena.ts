/**
 * Wszystkie sprawdzenia belki bez pól do rysowania. Te same funkcje i w tej samej kolejności składa `analizuj`, ale tu nie liczymy
 * czterech stanów do oglądania ani obwiedni reakcji, więc ocena trwa połowę tego czasu. Potrzebują jej szukanie granicy i dobór.
 */
import type { Model } from '../model.ts';
import { pozarBelki } from '../pozar/w-pionie.ts';
import { sprawdzeniaGraniczne } from '../sgn/granice.ts';
import { nosnosciWzdluz } from '../sgn/index.ts';
import { przygotujUzytkowanie, sprawdzeniaSgu } from '../sgu/index.ts';
import type { Przypadek } from '../statyka/belka.ts';
import { obwiedniaSgn, wspolczynnikiStanu } from '../statyka/kombinacje.ts';
import type { Sprawdzenie } from '../wyniki.ts';
import type { Podstawa } from './elementy.ts';

export interface Ocena extends Podstawa {
  sprawdzenia: Sprawdzenie[];
}

export function ocenBelke(model: Model, przypadki: Przypadek[], zUzytkowalnoscia: boolean): Ocena {
  const sgn = obwiedniaSgn(model, przypadki);
  const analiza = nosnosciWzdluz(model, sgn, przypadki);
  const { nosnosci } = analiza;
  const { pozar } = model.projekt;
  const sprawdzenia = [...analiza.sprawdzenia, ...sprawdzeniaGraniczne({ model, przypadki, analiza: { sgn, ...analiza } })];
  if (zUzytkowalnoscia) {
    const uzytkowanie = przygotujUzytkowanie(model, przypadki);
    // Ten sam układ dodaje do kandydatów `analizuj`. Rysy ukośne nie zmieniają ugięcia, więc ich tu nie liczymy.
    uzytkowanie.pokazUklad(wspolczynnikiStanu(model, przypadki, 'quasiStala'), new Uint8Array(model.x.length));
    sprawdzenia.push(...sprawdzeniaSgu(uzytkowanie).sprawdzenia);
  }
  if (pozar) sprawdzenia.push(...pozarBelki(model, { przypadki, sgn, nosnosci }, pozar).sprawdzenia);
  return { model, analiza, sprawdzenia };
}

export const przekroczone = (s: Sprawdzenie): boolean => s.status === 'przekroczone';
