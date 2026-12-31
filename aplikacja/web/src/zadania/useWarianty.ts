import { useMemo } from 'react';

import { kolejkaKawalkow, rozgrzejPoBryle, useWynikZWatku } from '../stan/kolejka-watku.ts';
import type { Postep, Zlecenie } from './licz.ts';

export interface UmowaZadan {
  readonly pytanie: Zlecenie;
  readonly kawalek: Postep;
  readonly odpowiedz: Postep;
}

const liczenie = kolejkaKawalkow<UmowaZadan>(() => new Worker(new URL('./pracownik.ts', import.meta.url), { type: 'module' }), (_, postep) => postep, { gdyNiktNieCzeka: () => 'przerwijPoKawalku' });

rozgrzejPoBryle(liczenie);

export interface Liczone {
  zlecenie: Zlecenie;
  /** null = obliczenie się nie udało. */
  postep: Postep | null;
}

/** Ostatni wynik i zlecenie, z którego powstał. Dopóki nowy nie przyjdzie, zostaje poprzedni. `zlecenie` musi mieć stałą referencję. */
export function useWarianty(zlecenie: Zlecenie | null): Liczone | null {
  const gotowe = useWynikZWatku(liczenie, zlecenie);

  return useMemo(() => gotowe && { zlecenie: gotowe.pytanie, postep: gotowe.stan === 'nieudane' ? null : gotowe.wynik }, [gotowe]);
}
