import type { Uwaga } from '@strzemie/silnik';

export interface ZUwagami {
  uwagi: readonly Uwaga[];
}

export function ostrzezenia(...rachunki: readonly ZUwagami[]): Uwaga[] {
  const wedlugTresci = new Map<string, Uwaga>();

  for (const { uwagi } of rachunki) {
    for (const uwaga of uwagi) {
      if (uwaga.poziom !== 'informacja' && !wedlugTresci.has(uwaga.tresc)) wedlugTresci.set(uwaga.tresc, uwaga);
    }
  }

  return [...wedlugTresci.values()];
}
