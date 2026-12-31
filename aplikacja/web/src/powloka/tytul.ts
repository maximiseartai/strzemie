import type { Strona } from '../stan/widok.ts';

const PROGRAM = 'Strzemię';

export function tytulOkna(strona: Strona, nazwa: string): string {
  return strona === 'nowa' ? PROGRAM : `${nazwa}, ${PROGRAM}`;
}
