import { jestDwuteownikiem, type Profil } from './profile.ts';

const MM3_NA_CM3 = 1000;

const jestZeStalaPolka = (p: Profil): boolean => jestDwuteownikiem(p) && p.seria !== 'IPN';

export function wskaznikPlastyczny(p: Profil): number | null {
  if (!jestZeStalaPolka(p)) return null;
  const [h, b, tw, tf, r] = p.wymiary as readonly [number, number, number, number, number];
  const zaokraglenia = ((4 - Math.PI) / 2) * r ** 2 * (h - 2 * tf) + ((3 * Math.PI - 10) / 3) * r ** 3;

  return ((tw * h ** 2) / 4 + (b - tw) * (h - tf) * tf + zaokraglenia) / MM3_NA_CM3;
}
