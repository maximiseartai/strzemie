/**
 * Wszystkie sprawdzenia belki bez pól do rysowania. Te same funkcje i w tej samej kolejności składa `analizuj`, ale tu nie liczymy
 * czterech stanów do oglądania ani obwiedni reakcji, więc ocena trwa połowę tego czasu. Potrzebują jej szukanie granicy i dobór.
 */
import type { Model } from '../model.ts';
import { pozarBelki } from '../pozar/w-pionie.ts';
import { nosnoscBelki } from '../sgn/sytuacje.ts';
import { przygotujUzytkowanie, sprawdzeniaSgu } from '../sgu/index.ts';
import type { Przypadek } from '../statyka/belka.ts';
import { wspolczynnikiStanu } from '../statyka/kombinacje.ts';
import { wgNormy, type SprawdzenieZeZrodlem } from '../normy.ts';
import type { Sprawdzenie } from '../wyniki.ts';
import type { Podstawa } from './elementy.ts';

export interface Ocena extends Podstawa {
  sprawdzenia: SprawdzenieZeZrodlem[];
}

export function ocenBelke(model: Model, przypadki: Przypadek[], zUzytkowalnoscia: boolean): Ocena {
  const analiza = nosnoscBelki(model, przypadki);
  const { pozar } = model.projekt;
  const sprawdzenia = wgNormy('EC2-1-1:2008', [...analiza.sprawdzenia, ...analiza.graniczne]);
  if (zUzytkowalnoscia) {
    const uzytkowanie = przygotujUzytkowanie(model, przypadki);
    // Ten sam układ dodaje do kandydatów `analizuj`. Rysy ukośne nie zmieniają ugięcia, więc ich tu nie liczymy.
    uzytkowanie.pokazUklad(wspolczynnikiStanu(model, przypadki, 'quasiStala'), new Uint8Array(model.x.length));
    sprawdzenia.push(...wgNormy('EC2-1-1:2008', sprawdzeniaSgu(uzytkowanie).sprawdzenia));
  }
  if (pozar) sprawdzenia.push(...pozarBelki(model, { przypadki, ...analiza.trwala }, pozar).sprawdzenia);
  return { model, analiza, sprawdzenia };
}

export const przekroczone = (s: Sprawdzenie): boolean => s.status === 'przekroczone';
