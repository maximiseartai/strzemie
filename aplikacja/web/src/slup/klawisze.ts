/** Skróty słupa: te same litery i cyfry co w belce. */
import { useEffect } from 'react';
import { jestSamymSlupem, slupNaEkranie, useUklad } from '../stan/uklad.ts';
import { useWidok } from '../stan/widok.ts';
import type { IdWidoku } from '../scena/kadr.ts';
import { wrocDoRamy } from './otworz.ts';
import { patrz } from './patrz.ts';
import { otworzGrupe, useStanSlupa, type GrupaSlupa } from './stan.ts';

const GRUPA: Partial<Record<string, GrupaSlupa>> = { d: 'wysokosc', b: 'wysokosc', k: 'ksztalt', p: 'ksztalt', m: 'materialy', z: 'zbrojenie', o: 'sily' };
const KIERUNEK: Partial<Record<string, IdWidoku>> = { Digit0: 'start', Digit1: 'bok', Digit2: 'przod', Digit3: 'gora' };
const wPolu = (cel: EventTarget | null): boolean => cel instanceof Element && cel.closest('input:not([type="checkbox"], [type="radio"], [type="range"]), textarea, select, [role="combobox"], [role="listbox"], [role="menu"], [role="dialog"]') !== null;

function klawisz(e: KeyboardEvent): void {
  const stan = useUklad.getState();
  if (slupNaEkranie(stan) === null || useWidok.getState().strona !== 'belka' || wPolu(e.target) || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
  const zrobione = () => { e.preventDefault(); e.stopPropagation(); };
  const { otwarte } = useStanSlupa.getState();
  if (e.key === 'Escape') {
    // Najpierw prawy pasek, a tym zajmuje się powłoka.
    if (useWidok.getState().panel !== null) return;
    if (otwarte !== null) otworzGrupe(null);
    else if (!jestSamymSlupem(stan.uklad!)) wrocDoRamy();
    else return;
    return zrobione();
  }
  const kierunek = e.shiftKey ? undefined : KIERUNEK[e.code];
  if (kierunek && useWidok.getState().widok === '3d') {
    patrz(kierunek);
    return zrobione();
  }
  const grupa = GRUPA[e.key.toLowerCase()];
  if (!grupa) return;
  otworzGrupe(otwarte === grupa ? null : grupa);
  useWidok.setState({ lewySchowany: false });
  zrobione();
}

export function useKlawisze(): void {
  useEffect(() => {
    window.addEventListener('keydown', klawisz, { capture: true });
    return () => window.removeEventListener('keydown', klawisz, { capture: true });
  }, []);
}
