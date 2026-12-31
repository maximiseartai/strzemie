/** Podparcie słupa ze skryptu: oś, dwa końce i kształt, w jakim słup się wyboczy. */
import type { IdPodparcia } from '@strzemie/edycja/slup';
import css from './dane.module.css';
import { zKropka } from '@strzemie/silnik/zapis';

const [X, DOL, GORA] = [28, 54, 12] as const;
/** Kształt wyboczenia od dołu do góry, w częściach największego wychylenia. */
const KSZTALT: Record<IdPodparcia, (t: number) => number> = {
  a: (t) => Math.sin(Math.PI * t), b: (t) => 1 - Math.cos((Math.PI * t) / 2),
  c: (t) => { const k = 4.4934; return (Math.sin(k * t) - k * Math.cos(k * t) + k * (1 - t)) / 6.6; },
  d: (t) => (1 - Math.cos(2 * Math.PI * t)) / 2, e: (t) => (1 - Math.cos(Math.PI * t)) / 2,
};
export const ksztaltWyboczenia = (id: IdPodparcia, dol: number, gora: number, x: number, ile: number): string =>
  Array.from({ length: 25 }, (_, i) => { const t = i / 24; return `${i ? 'L' : 'M'}${zKropka(x + ile * KSZTALT[id](t))} ${zKropka(dol + (gora - dol) * t)}`; }).join('');

const kreski = (y: number, wDol: boolean): string => Array.from({ length: 5 }, (_, i) => `M${X - 10 + 5 * i} ${y}l-4 ${wDol ? 5 : -5}`).join('');
export function SchematPodparcia({ id }: { id: IdPodparcia }) {
  const gora = GORA;
  const dx = id === 'b' || id === 'e' ? 12 : 0;
  return (
    <svg className={css.znak} viewBox="0 0 56 64" aria-hidden>
      <path className={css.os} d={`M${X} ${DOL}V${gora}`} />
      <path className={css.wygiety} d={ksztaltWyboczenia(id, DOL, gora, X, id === 'd' ? 8 : 12)} />
      {id === 'a' ? <><path className={css.tlo} d={`M${X} ${DOL}l-6 6h12z`} /><path className={css.podloze} d={`M${X - 10} ${DOL + 6}h20`} /></> : <path className={css.podloze} d={`M${X - 11} ${DOL}h22${kreski(DOL, true)}`} />}
      {id === 'a' || id === 'c' ? <><circle className={css.tlo} cx={X} cy={gora} r={3} /><path className={css.podloze} d={`M${X - 3} ${gora}h-8M${X - 11} ${gora - 5}v10`} /></> : null}
      {id === 'd' || id === 'e' ? <path className={css.podloze} d={`M${X + dx - 11} ${gora}h22${kreski(gora, false).replaceAll(/M(-?[\d.]+)/g, (_, x: string) => `M${Number(x) + dx}`)}`} /> : null}
    </svg>
  );
}
