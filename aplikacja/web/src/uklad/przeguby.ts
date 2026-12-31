import type { Uklad } from '@strzemie/uklady';
import type { Px } from '../kamera/rzut.ts';
import { jestPrzegubem, maPrzegub } from '@strzemie/edycja/uklad';

const OD_WEZLA_PX = 10;

export interface PrzegubPreta {
  klucz: string;
  x: number;
  y: number;
}

export function przegubyPretow(u: Uklad, wezly: ReadonlyMap<string, Px>): PrzegubPreta[] {
  return u.prety.flatMap((p) => (['od', 'do'] as const).flatMap((koniec) => {
    if (!maPrzegub(p, koniec) || p.praca || jestPrzegubem(u, p[koniec])) return [];
    const [a, b] = [wezly.get(p[koniec])!, wezly.get(p[koniec === 'od' ? 'do' : 'od'])!];
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const L = Math.hypot(dx, dy) || 1;

    return [{ klucz: p.id + koniec, x: a[0] + (dx / L) * OD_WEZLA_PX, y: a[1] + (dy / L) * OD_WEZLA_PX }];
  }));
}
