/** O ile płyta jest wygięta na obrazie. Korzysta z tego bryła, podpisy i chwytanie, więc siła stoi zawsze na płycie, a nie nad nią. */
import type { Powierzchnia, Punkt } from '@strzemie/powierzchnie';
import type { WynikPlyty } from '@strzemie/edycja/powierzchnia-wynik';
import { wymiar } from '@strzemie/edycja/powierzchnia';
import { ekran } from './stan.ts';
import { useWynik, znajdz } from './wynik.ts';
import { wymagane } from '@strzemie/silnik/krotki';

/** Największe ugięcie jest na obrazie taką częścią większego boku. Mniej, a uniesionego naroża nie widać. */
const NA_OBRAZIE = 0.1;
export const najwiekszeUgiecie = ({ ruch, siatka: { wierzcholki } }: WynikPlyty): { dol: number; gora: number } => {
  let [dol, gora] = [0, 0];
  for (let i = 0; i < wierzcholki; i++) { dol = Math.max(dol, wymagane(ruch[3 * i], 'ruch')); gora = Math.min(gora, wymagane(ruch[3 * i], 'ruch')); }
  return { dol, gora: -gora };
};

/** Powiększenie z szeregu 1, 2, 5, 10 i tak dalej. */
export function powiekszenie(p: Powierzchnia, w: WynikPlyty): number {
  const { dol, gora } = najwiekszeUgiecie(w);
  const naj = Math.max(dol, gora);
  if (naj < 1e-9) return 1;
  const chce = (NA_OBRAZIE * wymiar(p)) / naj;
  const rzad = 10 ** Math.floor(Math.log10(Math.max(chce, 1)));
  return Math.max(1, ...[1, 2, 5].map((k) => k * rzad).filter((k) => k <= chce));
}

/** Przy prętach płyta jest prosta, bo tak wygląda na rysunku zbrojenia. */
export const jestWygieta = (): boolean => ekran().pokaz === 'ugiecie' || ekran().pokaz === 'momenty';

/** Wysokość płyty w punkcie względem nieugiętej, m, już powiększona. */
export function ugiecieNaObrazie(): (q: Punkt) => number {
  const w = useWynik.getState().dobry;
  if (w?.praca !== 'plyta' || !jestWygieta()) return () => 0;
  const { skala } = ekran();
  const f = znajdz(w);
  return ({ x, y }) => {
    const m = f(x, y);
    return m ? -skala * m.l.reduce((s, l, i) => s + l * wymagane(w.ruch[3 * wymagane(w.siatka.trojkaty[3 * m.t + i], 'trójkąt')], 'ruch'), 0) : 0;
  };
}
