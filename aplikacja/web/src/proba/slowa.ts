/** Ile obciążenia leży na belce, zwykłymi słowami. Procent odnosi się zawsze do tego, co wpisał użytkownik. */
import type { Projekt } from '@strzemie/silnik';
import { zapis, zJednostka } from '../format.ts';

/** Suma obciążeń wpisanych przez użytkownika, kN. null, gdy nie da się jej podać jedną liczbą: są w niej momenty albo siły w przeciwne strony. */
export function razem({ obciazenia, belka }: Projekt): number | null {
  const sily = obciazenia.flatMap((o) => {
    if (('kat' in o && o.kat) || ('pochylenie' in o && o.pochylenie)) return [Number.NaN];
    switch (o.rodzaj) {
      case 'sila': return [o.P];
      case 'liniowe': return [(o.x2 - o.x1) * o.q1, (o.x2 - o.x1) * o.q2].map((q) => q / 2);
      case 'pojazd': return o.osie.filter(({ dx }) => o.x + dx >= 0 && o.x + dx <= belka.dlugosc).map((s) => s.P);
      case 'moment':
      case 'skrecajacy':
      case 'skrecajace_liniowe':
      case 'temperatura': return [Number.NaN];
    }
  });
  const suma = sily.reduce((s, v) => s + v, 0);
  return suma > 0 && sily.every((v) => v >= 0) ? suma : null;
}

const kN = (v: number): string => (v < 10 ? zJednostka(v, 'sila') : `${zapis(v, 0)}\u202fkN`);

/** Pierwsza część jest ważniejsza: siła, a gdy nie da się jej zsumować, procent. */
export function obciazenieTeraz(mnoznik: number, suma: number | null): [ile: string, wobecWpisanego: string] {
  if (mnoznik <= 0) return ['Belka bez obciążenia', ''];
  const wobec = Math.abs(mnoznik - 1) < 0.005 ? 'tyle, ile wpisano' : `${zJednostka(100 * mnoznik, 'procent')} tego, co wpisano`;
  return suma === null ? [`Obciążenie: ${wobec}`, ''] : [`Obciążenie ${kN(mnoznik * suma)}`, wobec];
}

export function wytrzymala(mnoznik: number, suma: number | null): string {
  const wobec = mnoznik >= 1.5 ? `${zapis(mnoznik, 1)} razy więcej, niż wpisano`
    : mnoznik >= 1.005 ? `o ${zJednostka(100 * (mnoznik - 1), 'procent')} więcej, niż wpisano`
      : mnoznik > 0.995 ? 'tyle, ile wpisano' : `${zJednostka(100 * mnoznik, 'procent')} tego, co wpisano`;
  return `Wytrzymała ${mnoznik < 0.995 ? 'tylko ' : ''}${suma === null ? wobec : `${kN(mnoznik * suma)}, ${wobec}`}.`;
}
