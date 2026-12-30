/** Rozpoznanie poza wątkiem ekranu. Gdy ktoś pisze dalej, liczy się tylko najnowsze pytanie. */
import { useEffect, useState } from 'react';
import type { Wynik, Zadanie } from './licz.ts';

export interface Gotowe {
  zadanie: Zadanie;
  /** null = obliczenie się nie udało. */
  wynik: Wynik | null;
}
interface Czekajace { zadanie: Zadanie; oddaj: (w: Wynik | null) => void }

let pracownik: Worker | null = null;
let trwa: Czekajace | null = null;
let nastepne: Czekajace | null = null;

function uruchom(): Worker {
  const w = new Worker(new URL('./pracownik.ts', import.meta.url), { type: 'module' });
  const oddaj = (wynik: Wynik | null) => {
    trwa?.oddaj(wynik);
    trwa = nastepne;
    nastepne = null;
    if (trwa) w.postMessage(trwa.zadanie);
  };
  w.onmessage = ({ data }: MessageEvent<Wynik>) => oddaj(data);
  w.onerror = () => oddaj(null);
  return w;
}

// Kod obliczeń pobiera się dopiero po bryle, żeby jej nie opóźniał, ale zanim ktoś o niego poprosi: gdy serwer się zatrzyma, będzie za późno.
if (typeof Worker !== 'undefined') {
  const poBryle = () => void import('../scena/index.tsx').catch(() => undefined).then(() => { pracownik ??= uruchom(); });
  if (document.readyState === 'complete') poBryle();
  else window.addEventListener('load', poBryle, { once: true });
}

export function useLicz(zadanie: Zadanie | null): Gotowe | null {
  const [gotowe, ustaw] = useState<Gotowe | null>(null);
  useEffect(() => {
    if (!zadanie) return;
    const c: Czekajace = { zadanie, oddaj: (wynik) => ustaw({ zadanie, wynik }) };
    pracownik ??= uruchom();
    if (trwa) nastepne = c;
    else { trwa = c; pracownik.postMessage(zadanie); }
  }, [zadanie]);
  return gotowe;
}
