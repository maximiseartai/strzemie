/** Mały schemat przy liczbie z obwiedni: które przęsła są obciążone, gdy w tym miejscu jest najwięcej. */
import { ukladPrzesel, type Model, type PrzesloWUkladzie } from '@strzemie/silnik';
import css from './wykresy.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

/** Dwa stany podwojonej stacji różnią się tylko siłą poprzeczną, więc bierzemy tę po prawej, tak jak liczba obok. */
export function ukladWMiejscu(model: Model, sila: 'M' | 'V', x: number, znak: 1 | -1): PrzesloWUkladzie[] | null {
  const i = model.x.findLastIndex((v) => v <= x + 1e-9);
  const blizsza = i + 1 < model.x.length && wymagane(model.x[i + 1], 'położenie') - x < x - wymagane(model.x[i], 'położenie') ? i + 1 : i;
  return ukladPrzesel(model, sila, blizsza, znak);
}

const NA_PRZESLO = 20;
const NAJSZERSZY = 88;
export const szerokoscUkladu = (przesla: readonly PrzesloWUkladzie[]): number => Math.min(NA_PRZESLO * przesla.length, NAJSZERSZY);

/** Belka z podporami, a nad obciążonymi przęsłami pasek obciążenia. Wysokość mieści się w płytce pod liczbą. */
export function SchematUkladu({ przesla, x, y }: { przesla: readonly PrzesloWUkladzie[]; x: number; y: number }) {
  const L = wymagane(przesla.at(-1), 'przęsło').do;
  const szer = szerokoscUkladu(przesla);
  const px = (v: number) => x + (v / L) * szer;
  const opis = `obciążone przęsła: ${przesla.flatMap((p, i) => (p.obciazone ? [i + 1] : [])).join(', ') || 'żadne'}`;
  return (
    <g className={css.uklad} role="img" aria-label={opis} data-uklad={przesla.map((p) => (p.obciazone ? 1 : 0)).join('')}>
      {przesla.map((p) => (p.obciazone ? <rect key={p.od} x={px(p.od) + 0.75} y={y - 6} width={px(p.do) - px(p.od) - 1.5} height={6} /> : null))}
      <path d={`M${px(0)} ${y + 2}H${px(L)}${[...new Set(przesla.flatMap((p) => [p.od, p.do]))].map((v) => `M${px(v)} ${y + 2}l-2.5 4h5z`).join('')}`} />
    </g>
  );
}
