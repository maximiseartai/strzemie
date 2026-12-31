import { plKrotko as pl, texKrotko as tex } from '@strzemie/silnik/zapis';

export { pl, tex };

/** Liczba ze znakiem, jak w tablicach współczynników ciśnienia. */
export const texZnak = (v: number, miejsca = 2): string => (v > 0 ? `+${tex(v, miejsca)}` : tex(v, miejsca));

/** Liczba w środku wzoru, ujemna w nawiasie. */
export const texNawias = (v: number, miejsca = 2): string => (v < 0 ? `(${tex(v, miejsca)})` : tex(v, miejsca));

export const plZnak = (v: number, miejsca = 2): string => (v > 0 ? `+${pl(v, miejsca)}` : pl(v, miejsca));
