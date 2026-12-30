/** Skręcenie belki, która jeszcze niesie: ile razy je powiększyć, żeby było widać, i jak narysować obrócony przekrój. */
import type { Tablica } from '../wyniki.ts';

/** Największy kąt na ekranie, rad. Ok. 8 stopni widać od razu, a belka nadal wygląda jak belka. */
const NA_EKRANIE = 0.14;
/** Mniejszego skręcenia nie pokazujemy, bo to zaokrąglenia, a nie ruch, mrad. */
const PROG = 0.01;

/**
 * Mnożnik powiększenia dla `katSkrecenia` (mrad): 1, 2 albo 5 razy potęga dziesięciu, więc podpis „50 razy większe" da się zapamiętać.
 * null = belka się nie skręca, nie ma czego podpisywać.
 */
export function powiekszenieSkrecenia(kat: Tablica): number | null {
  const najwiekszy = kat.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  if (!(najwiekszy > PROG)) return null;
  const dokladnie = NA_EKRANIE / (najwiekszy / 1000);
  if (dokladnie <= 1) return 1;
  const rzad = 10 ** Math.floor(Math.log10(dokladnie));
  return Math.max(1, [5, 2, 1].find((k) => k * rzad <= dokladnie)! * rzad);
}

/**
 * Obrys przekroju obrócony wokół środka ciężkości, na tle nieobróconego. Dodatni kąt przechyla górę ku patrzącemu, czyli w stronę +z,
 * tak samo jak dodatni moment skręcający. Punkty w mm, kąt w rad już po powiększeniu.
 */
export const obrocPrzekroj = (obrys: readonly { y: number; z: number }[], yc: number, kat: number): { y: number; z: number }[] =>
  obrys.map(({ y, z }) => ({
    y: yc + (y - yc) * Math.cos(kat) - z * Math.sin(kat),
    z: (y - yc) * Math.sin(kat) + z * Math.cos(kat),
  }));
