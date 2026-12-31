import { useEffect, useState } from 'react';
import type { Postep, Zlecenie } from './licz.ts';
import { zNaszegoWatku } from '../stan/watek.ts';

type Odbiorca = (postep: Postep | null) => void;

let pracownik: Worker | null = null;
let numer = 0;
const odbiorcy = new Map<number, Odbiorca>();

function uruchom(): Worker {
  const w = new Worker(new URL('./pracownik.ts', import.meta.url), { type: 'module' });
  w.onmessage = zNaszegoWatku<{ nr: number; postep: Postep }>(({ nr, postep }) => odbiorcy.get(nr)?.(postep));
  w.onerror = () => {
    for (const oddaj of odbiorcy.values()) oddaj(null);
    pracownik = null;
  };
  return w;
}

// Kod liczenia pobiera się po bryle, ale zanim ktoś otworzy zadanie: gdy serwer się zatrzyma, będzie za późno.
if (typeof Worker !== 'undefined') void import('../scena/index.tsx').catch(() => undefined).then(() => { pracownik ??= uruchom(); });

export interface Liczone {
  zlecenie: Zlecenie;
  /** null = obliczenie się nie udało. */
  postep: Postep | null;
}

/** Ostatni wynik i zlecenie, z którego powstał. Dopóki nowy nie przyjdzie, zostaje poprzedni. `zlecenie` musi mieć stałą referencję. */
export function useWarianty(zlecenie: Zlecenie | null): Liczone | null {
  const [liczone, ustaw] = useState<Liczone | null>(null);
  useEffect(() => {
    if (!zlecenie) return;
    pracownik ??= uruchom();
    const nr = ++numer;
    odbiorcy.set(nr, (postep) => ustaw({ zlecenie, postep }));
    pracownik.postMessage({ nr, zlecenie });
    return () => { odbiorcy.delete(nr); };
  }, [zlecenie]);
  return liczone;
}
