/** Podpora, która zwykle tylko podpiera, nie utrzyma belki, gdy ta chce się od niej oderwać. */
import { pl } from '../sgn/wspolne.ts';
import type { Podpora } from '../schemat.ts';
import type { Reakcja, Uwaga } from '../wyniki.ts';

/** Mniejsza reakcja ujemna to zaokrąglenie, kN. */
const PROG = 1e-6;

/** Uwaga do każdej podpory przegubowej, którą w którymś układzie sił belka ciągnie w górę. */
export function uwagiUnoszenia(podpory: readonly Podpora[], uklady: readonly (readonly Reakcja[])[]): Uwaga[] {
  return podpory.flatMap((p, i): Uwaga[] => {
    const R = Math.min(...uklady.flat().filter((r) => r.idPodpory === p.id).map((r) => r.R));
    if (p.rodzaj === 'utwierdzenie' || !(R < -PROG)) return [];
    return [{
      poziom: 'ostrzezenie', pole: `belka.podpory.${i}`,
      tresc: `Belka unosi się na podporze ${p.id}: żeby tam została, trzeba ją przytrzymać siłą ${pl(-R, 1)} kN. Zakotwij ją albo dociąż. Obliczenia zakładają, że podpora trzyma.`,
    }];
  });
}
