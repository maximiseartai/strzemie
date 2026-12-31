export const STARY = 'pakiety/stary.ts';

export const NOWY = 'pakiety/nowy.ts';

export const JEDEN_KOMENTARZ = '// powód\nexport const a = 1;\n';

export const WYLACZ_OXLINT = ['oxlint', 'disable'].join('-');

export function plikOWierszach(liczba: number): string {
  return Array.from({ length: liczba }, (_, i) => `export const a${i} = ${i};\n`).join('');
}
