/** Skróty stopy. Litery grup i cyfry kierunków są te same co w belce, a cofanie i paski obsługuje powłoka. */
import { useEffect } from 'react';
import type { IdWidoku } from '../scena/kadr.ts';
import { useUklad } from '../stan/uklad.ts';
import { useWidok } from '../stan/widok.ts';
import { wPolu } from '../ui/w-polu.ts';
import { patrz } from './kadr.ts';
import { wroc } from './otworz.ts';
import { stanStopy, ustaw, type Grupa } from './stan.ts';
import { odwolajRuch } from './Uchwyt.tsx';
import { klucze } from '@strzemie/silnik/krotki';

export const KLAWISZ = { ksztalt: 'K', grunt: 'G', sily: 'O', zbrojenie: 'Z', materialy: 'M' } as const satisfies Record<Exclude<Grupa, 'warunki'>, string>;
const GRUPA = new Map<string, Grupa>(klucze(KLAWISZ).map((g) => [KLAWISZ[g].toLowerCase(), g]));
const KIERUNEK: Partial<Record<string, IdWidoku>> = { Digit0: 'start', Digit1: 'bok', Digit2: 'przod', Digit3: 'gora' };

function klawisz(e: KeyboardEvent): void {
  if (e.defaultPrevented) return;
  const zrobione = () => { e.preventDefault(); e.stopPropagation(); };
  if (e.key === 'Escape') {
    // Ruch da się odwołać zawsze, a reszta czeka, aż zamknie się pasek i pole.
    if (odwolajRuch()) zrobione();
    else if (!wPolu(e.target) && useWidok.getState().panel === null && useWidok.getState().strona === 'belka' && stanStopy().otwarte !== null) {
      ustaw({ otwarte: null });
      zrobione();
    } else if (!wPolu(e.target) && useWidok.getState().panel === null && useUklad.getState().stopa !== null) {
      void wroc();
      zrobione();
    }
    return;
  }
  if (wPolu(e.target) || e.metaKey || e.ctrlKey || e.altKey || useWidok.getState().strona !== 'belka') return;
  const kierunek = e.shiftKey ? undefined : KIERUNEK[e.code];
  if (kierunek && useWidok.getState().widok === '3d') {
    patrz(kierunek);
    return zrobione();
  }
  const grupa = GRUPA.get(e.key.toLowerCase());
  if (grupa) {
    otworzGrupe(stanStopy().otwarte === grupa ? null : grupa);
    zrobione();
  }
}

export function otworzGrupe(otwarte: Grupa | null): void {
  ustaw({ otwarte });
  if (otwarte !== null) useWidok.setState({ lewySchowany: false });
}

export function useKlawisze(): void {
  useEffect(() => {
    window.addEventListener('keydown', klawisz, { capture: true });
    return () => window.removeEventListener('keydown', klawisz, { capture: true });
  }, []);
}
