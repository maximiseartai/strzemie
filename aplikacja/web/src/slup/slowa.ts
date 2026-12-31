import { wykorzystanie } from '../format.ts';

export const zapasSilSlowami = (mnoznik: number): string | null =>
  (mnoznik >= 1 && Number.isFinite(mnoznik) ? `Wszystkie siły mogą naraz wzrosnąć o ${wykorzystanie(mnoznik - 1)}. Imperfekcja i drugi rząd rosną wtedy razem z nimi.` : null);

/** Nazwy zestawów tak, jak pisze się je na zajęciach. */
const SKROTY: readonly [RegExp, string][] = [
  [/^największa siła$/i, 'N max'], [/^najmniejsza siła$/i, 'N min'], [/^największy moment wokół osi y$/i, 'M max'], [/^najmniejszy moment wokół osi y$/i, 'M min'], [/^największy moment wokół osi z$/i, 'Mz max'], [/^najmniejszy moment wokół osi z$/i, 'Mz min'],
];

/** null = zestaw pośredni, w którym siła i moment rosną razem i żadne z nich nie jest największe. */
export function skrotZestawu(nazwa: string): string | null {
  if (nazwa.startsWith('Siła i moment razem')) return null;
  const przechyl = /, (przechył [^,]+)$/.exec(nazwa)?.[1];
  const czesci = nazwa.replace(/, przechył [^,]+$/, '').split(', ').map((c) => SKROTY.find(([w]) => w.test(c))?.[1] ?? c);

  return [czesci.join(', '), przechyl].filter(Boolean).join(', ');
}
