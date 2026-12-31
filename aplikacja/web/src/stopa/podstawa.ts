import { wymagane } from '@strzemie/silnik/krotki';
import type { Uklad } from '@strzemie/uklady';

import { useUklad } from '../stan/uklad.ts';

export const podstawaZ = <Stopien>({ stopnie }: { readonly stopnie: readonly Stopien[] }): Stopien => wymagane(stopnie[0], 'podstawa stopy');

export const otwartaRama = (): Uklad => wymagane(useUklad.getState().uklad, 'otwarta rama');

export const policzonaZ = <Policzone>({ policzone }: { readonly policzone: Policzone | null }): Policzone => wymagane(policzone, 'policzona stopa');

export const NAROZA_PROSTOKATA = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
