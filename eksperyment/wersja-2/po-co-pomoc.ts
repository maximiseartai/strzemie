/** Przegląd i jego potwierdzenie silnikiem, dla `po-co.ts`. */
import { potwierdz } from '@strzemie/zestaw';
import type { WariantBelki, Zadanie } from '@strzemie/uproszczony';

export { podziel, polacz, przeszukaj, skutki, type WynikSzukania, type Zadanie } from '@strzemie/uproszczony';

/** Pierwsze dziesięć pozycji listy sprawdzone silnikiem. */
export function potwierdzenia(z: Zadanie, lista: readonly WariantBelki[]): { potwierdzone: boolean[]; powody: string[] } {
  const wyniki = lista.slice(0, 10).map((v) => potwierdz(z, v, 'B').przekroczone);
  return { potwierdzone: wyniki.map((p) => p.length === 0), powody: wyniki.flatMap((p) => p.map((s) => `${s.id} ${s.wytezenie.toFixed(2)}`)) };
}
