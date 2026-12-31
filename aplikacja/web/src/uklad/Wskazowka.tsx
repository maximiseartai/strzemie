import { zUkosa, rzut, type Kamera } from '../kamera/rzut.ts';
import { useUklad } from '../stan/uklad.ts';
import type { Punkt } from '@strzemie/edycja/uklad';
import type { OsieKonstrukcyjne } from './osie.ts';
import { useRysowanie } from './stan.ts';
import css from './wskazowka.module.css';

const PORTAL: readonly Punkt[] = [{ x: 0, y: 0, z: 0 }, { x: 0, y: 3, z: 0 }, { x: 5, y: 3, z: 0 }, { x: 5, y: 0, z: 0 }];

const RZUT: readonly Punkt[] = [{ x: 0, y: 0, z: 0 }, { x: 5, y: 0, z: 0 }, { x: 5, y: 0, z: -4 }, { x: 0, y: 0, z: -4 }];

function pierwszePole({ x: [x0 = 0, x1 = x0], z: [z0 = 0, z1 = z0] }: OsieKonstrukcyjne): readonly Punkt[] {
  return [{ x: x0, y: 0, z: z0 }, { x: x1, y: 0, z: z0 }, { x: x1, y: 0, z: z1 }, { x: x0, y: 0, z: z1 }];
}

export function Wskazowka({ k }: { k: Kamera }) {
  const pusta = useUklad((s) => s.uklad!.prety.length === 0);
  const czeka = useRysowanie((s) => s.narzedzie === 'pret' && s.od === null && s.wpis === null);

  const osie = useRysowanie((s) => s.osie);

  if (!pusta || !czeka) return null;

  const wPrzestrzeni = zUkosa(k);
  const punkty = (wPrzestrzeni ? (osie ? pierwszePole(osie) : RZUT) : PORTAL).map(rzut(k));

  return (
    <svg className={css.wskazowka} aria-hidden data-wskazowka="">
      <path className={css.droga} pathLength={1} d={`M${punkty.map((p) => p.join(' ')).join('L')}${wPrzestrzeni ? 'Z' : ''}`} />
      {punkty.map(([x, y], i) => <circle key={`${i}`} className={css.klik} data-nr={i} cx={x} cy={y} r={5} />)}
    </svg>
  );
}
