/** Przekrój belki z prętami i strzemionami, w podanej skali. Belki obok siebie mają jedną skalę, więc widać, która jest większa. */
import type { WariantBelki } from '@strzemie/uproszczony';
import css from './rysunek.module.css';

export function RysunekPrzekroju({ belka: { b, h, c, nDol, fiDol, nGora, fiGora, fiStrz, ramiona }, skala }: Pick<WariantBelki, 'belka'> & { skala: number }) {
  const s = c + fiStrz / 2;
  const doPreta = c + fiStrz;
  const rzad = (n: number, fi: number, y: number) => Array.from({ length: n }, (_, i) => (
    <circle key={`${y}-${i}`} cx={doPreta + fi / 2 + (i * (b - 2 * doPreta - fi)) / (n - 1)} cy={y} r={Math.max(fi / 2, 1.2 / skala)} />
  ));
  return (
    <svg className={css.przekroj} width={b * skala} height={h * skala} viewBox={`0 0 ${b} ${h}`} aria-hidden>
      <rect className={css.beton} width={b} height={h} />
      <rect className={css.strzemie} x={s} y={s} width={b - 2 * s} height={h - 2 * s} rx={2 * fiStrz} />
      {ramiona > 2 ? <rect className={css.strzemie} x={s + (b - 2 * s) / 3} y={s} width={(b - 2 * s) / 3} height={h - 2 * s} rx={2 * fiStrz} /> : null}
      {rzad(nGora, fiGora, doPreta + fiGora / 2)}
      {rzad(nDol, fiDol, h - doPreta - fiDol / 2)}
    </svg>
  );
}
