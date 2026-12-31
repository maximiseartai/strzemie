import type { Profil } from './profile.ts';

const MM3_NA_CM3 = 1000;

export function wskaznikPlastyczny({ seria, wymiary }: Profil): number | null {
  if (wymiary.rodzaj !== 'dwuteownik' || seria === 'IPN') return null;
  const { h, b, tw, tf, r1: r } = wymiary;
  const zaokraglenia = ((4 - Math.PI) / 2) * r ** 2 * (h - 2 * tf) + ((3 * Math.PI - 10) / 3) * r ** 3;

  return ((tw * h ** 2) / 4 + (b - tw) * (h - tf) * tf + zaokraglenia) / MM3_NA_CM3;
}
