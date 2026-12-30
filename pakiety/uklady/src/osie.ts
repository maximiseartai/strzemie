/** Osie prętów i węzłów oraz kierunki obciążeń. Macierz osi ma wiersze x, y, z, więc razy wektor globalny daje składowe w tych osiach. */
import { skladowe } from '@strzemie/silnik';
import type { PodporaWezla, Wezel } from './schemat.ts';

export type Wektor = readonly [number, number, number];
/** Trzy wiersze po trzy liczby. */
export type Osie = Float64Array;

export const iloczyn = (a: Wektor, b: Wektor): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const wektorowo = (a: Wektor, b: Wektor): Wektor => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const wiersz = (o: Osie, i: 0 | 1 | 2): Wektor => [o[3 * i]!, o[3 * i + 1]!, o[3 * i + 2]!];

/** Sinus i cosinus stopni, dokładne dla wielokrotności 90°, z tej samej funkcji co kąty obciążeń belki. */
const sinCos = (kat: number): [number, number] => {
  const { pion, bok } = skladowe({ kat }, 0);
  return [bok, pion];
};

/** Tak mało pochylony pręt jest pionowy, m na metr. Bez progu zaokrąglenie współrzędnych decydowałoby, w którą stronę patrzy przekrój słupa. */
const PION = 1e-5;

/** Osie przekroju pręta: x wzdłuż, y do góry przekroju, z w bok. */
export function osiePreta(a: Wezel, b: Wezel, obrot = 0): { L: number; osie: Osie } {
  const L = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
  const x: Wektor = [(b.x - a.x) / L, (b.y - a.y) / L, (b.z - a.z) / L];
  const [ex, ey, ez] = x;
  const poziomo = Math.hypot(ex, ez);
  const y0: Wektor = poziomo < PION
    ? [-Math.sqrt(1 - ex * ex), (ex * ey) / Math.sqrt(1 - ex * ex), (ex * ez) / Math.sqrt(1 - ex * ex)]
    : [(-ey * ex) / poziomo, poziomo, (-ey * ez) / poziomo];
  const z0 = wektorowo(x, y0);
  const [s, c] = sinCos(obrot);
  return { L, osie: Float64Array.of(...x, ...y0.map((v, i) => c * v - s * z0[i]!), ...z0.map((v, i) => c * v + s * y0[i]!)) };
}

/** Osie obróconej podpory. null = globalne. */
export function osiePodpory({ obrot }: Pick<PodporaWezla, 'obrot'>): Osie | null {
  const { x = 0, y = 0, z = 0 } = obrot ?? {};
  if (x === 0 && y === 0 && z === 0) return null;
  const [[sx, cx], [sy, cy], [sz, cz]] = [sinCos(x), sinCos(y), sinCos(z)];
  return Float64Array.of(
    cz * cy, sz * cy, -sy,
    cz * sy * sx - sz * cx, sz * sy * sx + cz * cx, cy * sx,
    cz * sy * cx + sz * sx, sz * sy * cx - cz * sx, cy * cx,
  );
}

export interface Kierunek {
  kat?: number | undefined;
  pochylenie?: number | undefined;
}

/** Kierunek siły w osiach globalnych. */
export function kierunekSily(k: Kierunek): Wektor {
  const { pion, bok, wzdluz } = skladowe(k, 0);
  return [wzdluz, -pion, bok];
}

/** Oś momentu w osiach globalnych, prawoskrętnie. Moment dodatni kręci zgodnie z zegarem, więc bez kątów jest to -z. */
export function osMomentu(k: Kierunek): Wektor {
  const { pion, bok, wzdluz } = skladowe(k, 0);
  return [wzdluz, -bok, -pion];
}
