import type { KierunekStopy, SilyStopy } from '@strzemie/silnik';

import { zJednostka } from '../format.ts';

import css from './plaski.module.css';
import cssRysunku from './rysunek.module.css';
import { n } from './skala.ts';

const DLUGOSC = 26;

const NIC = 0.05;

const GROT = 6;

export function SilyZeSlupa({ slup, kierunek, x, y }: { slup: SilyStopy; kierunek: KierunekStopy; x: number; y: number }) {
  const [H, M] = [slup.H[kierunek], slup.M[kierunek]];
  const [blizej, dalej] = [x - 4, x - 4 - DLUGOSC];
  const [od, dokad, wstecz] = H > 0 ? [dalej, blizej, -GROT] : [blizej, dalej, GROT];

  return (
    <g data-sily-slupa="">
      {Math.abs(H) < NIC ? null : (
        <>
          <path className={css.pozioma} d={`M${n(od)} ${n(y)}H${n(dokad)}m${wstecz} -4l${-wstecz} 4l${wstecz} 4`} />
          <text className={cssRysunku.opis} x={n(dalej) - 6} y={n(y) + 4} textAnchor="end">H = {zJednostka(Math.abs(H), 'sila')}</text>
        </>
      )}
      {Math.abs(M) < NIC ? null : (
        <>
          <path className={css.pozioma} d={M > 0 ? `M${n(dalej)} ${n(y) - 14}a13 11 0 0 1 24 -2m-6 -3l6 4l2 -7` : `M${n(dalej) + 24} ${n(y) - 14}a13 11 0 0 0 -24 -2m-2 -6l2 7l6 -4`} />
          <text className={cssRysunku.opis} x={n(dalej) - 6} y={n(y) - 14} textAnchor="end">M = {zJednostka(Math.abs(M), 'moment')}</text>
        </>
      )}
    </g>
  );
}
