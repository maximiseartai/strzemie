/** Długie obliczenia poza wątkiem ekranu. Podczas przeciągania liczy się zawsze najnowsze zadanie, a pośrednie przepadają. */
import { useEffect, useState } from 'react';
import type { Dobor, Projekt, UgiecieWCzasie } from '@strzemie/silnik';
import type { WynikUniesie, ZadanieUniesie } from './licz.ts';

interface Prace {
  uniesie: { zadanie: ZadanieUniesie; wynik: WynikUniesie };
  dobor: { zadanie: Projekt; wynik: Dobor };
  /** null = belki nie da się policzyć. */
  wCzasie: { zadanie: Projekt; wynik: UgiecieWCzasie | null };
}
type Rodzaj = keyof Prace;

export type Zlecenie = { [R in Rodzaj]: { rodzaj: R; zadanie: Prace[R]['zadanie'] } }[Rodzaj];
export type Odpowiedz = { [R in Rodzaj]: { rodzaj: R; wynik: Prace[R]['wynik'] } }[Rodzaj];

/** Wynik razem z zadaniem, z którego powstał, żeby liczba nigdy nie stała obok innego pytania. null = obliczenie się nie udało. */
export interface Gotowe<R extends Rodzaj> {
  zadanie: Prace[R]['zadanie'];
  wynik: Prace[R]['wynik'] | null;
}

interface Czekajace {
  zlecenie: Zlecenie;
  oddaj: (wynik: Odpowiedz['wynik'] | null) => void;
}

let pracownik: Worker | null = null;
let trwa: Czekajace | null = null;
const nastepne = new Map<Rodzaj, Czekajace>();

function wyslij(c: Czekajace): void {
  pracownik ??= uruchom();
  trwa = c;
  pracownik.postMessage(c.zlecenie);
}

function uruchom(): Worker {
  const w = new Worker(new URL('./pracownik.ts', import.meta.url), { type: 'module' });
  const oddaj = (wynik: Odpowiedz['wynik'] | null) => {
    trwa?.oddaj(wynik);
    trwa = null;
    for (const [rodzaj, c] of nastepne) {
      nastepne.delete(rodzaj);
      wyslij(c);
      break;
    }
  };
  w.onmessage = ({ data }: MessageEvent<Odpowiedz>) => oddaj(data.wynik);
  w.onerror = () => oddaj(null);
  return w;
}

// Kod obliczeń pobiera się dopiero po bryle, żeby jej nie opóźniał, ale zanim ktoś o niego poprosi: gdy serwer się zatrzyma, będzie za późno.
if (typeof Worker !== 'undefined') {
  const poBryle = () => void import('../scena/index.tsx').catch(() => undefined).then(() => { pracownik ??= uruchom(); });
  if (document.readyState === 'complete') poBryle();
  else window.addEventListener('load', poBryle, { once: true });
}

/** Ostatni gotowy wynik. null = jeszcze żadnego nie ma. `zadanie` musi mieć stałą referencję, dopóki pytanie jest to samo. */
export function usePraca<R extends Rodzaj>(rodzaj: R, zadanie: Prace[R]['zadanie'] | null): Gotowe<R> | null {
  const [gotowe, ustaw] = useState<Gotowe<R> | null>(null);
  useEffect(() => {
    if (!zadanie) return;
    const c: Czekajace = { zlecenie: { rodzaj, zadanie } as Zlecenie, oddaj: (wynik) => ustaw({ zadanie, wynik: wynik as Prace[R]['wynik'] | null }) };
    if (trwa) nastepne.set(rodzaj, c);
    else wyslij(c);
  }, [rodzaj, zadanie]);
  return gotowe;
}
