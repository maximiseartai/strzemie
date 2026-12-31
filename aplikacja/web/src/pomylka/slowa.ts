import { zapis } from '../format.ts';
import type { Odpowiedz } from './stan.ts';

const BELEK = 10;

const PROCENT = 100;

export const opisPekniecia = (peka: number): string => (peka === 0 ? 'Pękła pod własnym ciężarem' : `Pękła przy ${zapis(PROCENT * peka, 0)}%`);

export function opisObciazenia(procent: number, ciezarWlasny: boolean): string {
  if (procent > 0) return `${zapis(procent, 0)}% obciążenia z projektu`;

  return ciezarWlasny ? 'Tylko ciężar własny' : 'Bez obciążenia';
}

export const NAZWY_ODPOWIEDZI: Record<Odpowiedz, string> = { ostrzeze: 'Tak, ugnie się', nagle: 'Nie, pęknie nagle' };

const WYBOR: Record<Odpowiedz, string> = { ostrzeze: 'ostrzeże', nagle: 'pęknie nagle' };

function ileTakich(naDziesiec: number): string {
  if (naDziesiec === 0) return 'Tak nie kończy prawie żadna taka belka.';

  if (naDziesiec === BELEK) return 'Tak kończą prawie wszystkie takie belki.';

  return naDziesiec === 1 ? 'Tak kończy 1 taka belka na 10.' : naDziesiec < 5 ? `Tak kończą ${naDziesiec} takie belki na 10.` : `Tak kończy ${naDziesiec} takich belek na 10.`;
}

export function zdanieWyboru(wybor: Odpowiedz, bezOstrzezenia: number): string {
  const nagle = Math.round(BELEK * bezOstrzezenia);

  return `Twój wybór: ${WYBOR[wybor]}. ${ileTakich(wybor === 'nagle' ? nagle : BELEK - nagle)}`;
}
