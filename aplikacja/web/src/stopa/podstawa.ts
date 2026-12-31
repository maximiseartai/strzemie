import { pierwszy, wymagane } from '@strzemie/silnik/wspolne';
import type { Uklad } from '@strzemie/uklady';

import { useUklad } from '../stan/uklad.ts';

export const podstawaZ = <Stopien extends object>({ stopnie }: { readonly stopnie: readonly Stopien[] }): Stopien => pierwszy(stopnie, 'podstawa stopy');

export const otwartaRama = (): Uklad => wymagane(useUklad.getState().uklad, 'otwarta rama');

export function policzonaZ<Policzone>({ policzone }: { readonly policzone: Policzone | null }): Policzone {
  if (policzone === null) throw new Error('Brakuje: policzona stopa.');

  return policzone;
}

export const NAROZA_PROSTOKATA = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
