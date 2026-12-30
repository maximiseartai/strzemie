/** Pyta silnik, jaka siła zniszczy belkę. Zwraca ją podzieloną przez zmierzoną: 1 to trafienie, powyżej 1 model obiecuje za dużo. */
import { krzywaMK, nosnoscProby, type Model } from '@strzemie/silnik';
import { przygotujScinanie } from '../../../pakiety/silnik/src/nieliniowa/scinanie.ts';
import { prawoSkrecania } from '../../../pakiety/silnik/src/nieliniowa/skrecanie.ts';
import { belkaSkrecana, belkaZginana, przekrojZlozony, type Badanie } from '../belki.ts';
import type { Belka } from './dane.ts';

/** Strzemiona tak gęste, że belka na pewno nie zniszczy się od ścinania. Do belek, o których wiemy tylko, że się zgięły. */
const bezScinania = (b: Badanie): Badanie => ({ ...b, Asw: 1000, s: 50, fyw: 500 });

export function przewidz({ badanie: b, grupa, samoZginanie }: Belka): number {
  if (grupa === 'skrecanieZlozone') return ukladSil(b);
  const model = b.grupa === 'skrecanie' ? belkaSkrecana(b) : belkaZginana(samoZginanie ? bezScinania(b) : b);
  const w = nosnoscProby(model, { materialy: 'srednie' });
  if (!w.ok) throw new Error(w.powod);
  return w.mnoznik;
}

/** Mnożnik zmierzonego układu M, V i T, przy którym przekrój się wyczerpuje. Źródło podaje siły w przekroju, a nie całą belkę. */
function ukladSil(b: Badanie): number {
  const model: Model = przekrojZlozony(b);
  const sekcja = model.sekcje[0]!;
  const { Mu } = krzywaMK(model, sekcja, 'dol', 'srednie');
  const srodek = model.x.length >> 1;
  const prawo = prawoSkrecania(model, sekcja, model.beton.Ecm);
  const scinanie = przygotujScinanie(model, () => prawo);
  const niszczy = (m: number): boolean => {
    if (m * b.Mu! > Mu) return true;
    const stale = (v: number) => new Float64Array(model.x.length).fill(m * v);
    const s = scinanie({ M: stale(b.Mu!), V: stale(b.Vu!), T: stale(b.Tu!) }, () => Mu);
    return s.zarysowanie[srodek]! > 1 && s.kratownica[srodek]! > 1;
  };
  let [dol, gora] = [0, 20];
  for (let i = 0; i < 40; i++) {
    const m = (dol + gora) / 2;
    if (niszczy(m)) gora = m;
    else dol = m;
  }
  return dol;
}
