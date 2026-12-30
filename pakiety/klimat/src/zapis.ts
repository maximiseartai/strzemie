/** Liczby w krokach i w zdaniach. Zasady zapisu są te same co w krokach belki i ramy. */
export const tex = (v: number, miejsca = 2): string => v.toFixed(miejsca).replace('.', '{,}').replace(/(\{,\}\d*?)0+$/, '$1').replace(/\{,\}$/, '').replace(/^-0$/, '0');

/** Liczba ze znakiem, jak w tablicach współczynników ciśnienia. */
export const texZnak = (v: number, miejsca = 2): string => (v > 0 ? `+${tex(v, miejsca)}` : tex(v, miejsca));

/** Liczba w środku wzoru, ujemna w nawiasie. */
export const texNawias = (v: number, miejsca = 2): string => (v < 0 ? `(${tex(v, miejsca)})` : tex(v, miejsca));

export const pl = (v: number, miejsca = 2): string => tex(v, miejsca).replace('{,}', ',').replace('-', '−');
export const plZnak = (v: number, miejsca = 2): string => (v > 0 ? `+${pl(v, miejsca)}` : pl(v, miejsca));
