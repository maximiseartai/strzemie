import type { BelkaAlboUklad } from '../stan/dokument.ts';
import { useProjekt } from '../stan/projekt.ts';
import { useUklad } from '../stan/uklad.ts';

const cala = ({ uklad, pret }: Pick<ReturnType<typeof useUklad.getState>, 'uklad' | 'pret'>): BelkaAlboUklad | null => (pret ? null : uklad);

export const moje = (): BelkaAlboUklad => cala(useUklad.getState()) ?? useProjekt.getState().projekt;

export function useMoje(): BelkaAlboUklad {
  const projekt = useProjekt((s) => s.projekt);

  return useUklad(cala) ?? projekt;
}
