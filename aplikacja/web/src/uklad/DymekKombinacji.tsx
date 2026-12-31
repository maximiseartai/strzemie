/** Wartość i kombinacja słowami liczb, przy miejscu pod kursorem. Bez kursora milczy, bo największą wartość podaje już zdanie na górze. */
import type { Uklad } from '@strzemie/uklady';
import { zJednostka } from '../format.ts';
import type { Kamera } from '../kamera/rzut.ts';
import type { WMiejscu } from './obwiednia.ts';
import { opisKombinacji } from '@strzemie/edycja/schematy';
import { useRysowanie } from './stan.ts';
import { ukladPreta } from './wykres.ts';
import type { Obliczona } from './wynik.ts';
import css from './rysunek.module.css';

/** Połowa największej szerokości dymka i odstęp od krawędzi, px. */
const POL_DYMKA = 168;
/** Tyle miejsca nad wykresem potrzebuje dymek. Gdy go nie ma, staje pod prętem, px. */
const WYSOKOSC = 84;

interface Props {
  u: Uklad;
  k: Kamera;
  w: Obliczona;
  m: WMiejscu;
  /** Największa rzędna na rysunku, px. */
  wysokosc: number;
  /** Na telefonie dymek stoi zawsze u góry, bo przy palcu zakrywałby pół ramy. */
  uGory?: boolean;
  lewo: number;
  prawo: number;
}
export function DymekKombinacji({ u, k, w, m: { gdzie, sila, sklad }, wysokosc, uGory = false, lewo, prawo }: Props) {
  const wskazane = useRysowanie((s) => s.wskazane !== null && s.ciagnie === null);
  if (!wskazane) return null;
  const { stopa, szczyt } = ukladPreta(u, k, sila.nr, gdzie.co, Math.abs(w.naj[gdzie.co].wartosc), wysokosc).punkt(gdzie.x, sila.wartosc);
  const [gora, dol] = [Math.min(stopa[1], szczyt[1]) - 14, Math.max(stopa[1], szczyt[1]) + 14];
  const nad = gora >= WYSOKOSC;
  // W wąskim rysunku dymek jest szerszy od niego, więc staje na środku.
  const x = uGory || prawo - lewo < 2 * POL_DYMKA ? (lewo + prawo) / 2 : Math.min(Math.max(szczyt[0], lewo + POL_DYMKA), prawo - POL_DYMKA);
  return (
    <div className={css.kombinacja} data-kombinacja="" data-pod={nad && !uGory ? undefined : ''} style={{ left: x, top: uGory ? 0 : nad ? gora : dol }}>
      <b>{zJednostka(sila.wartosc, gdzie.co === 'M' ? 'moment' : 'sila')}</b>
      <span>{opisKombinacji(u, sklad, sila.kombinacja.strona)}</span>
    </div>
  );
}
