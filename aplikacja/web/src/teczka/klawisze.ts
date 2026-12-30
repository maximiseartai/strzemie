/** Skróty stropu. Cofanie i paski obsługuje powłoka. */
import { useEffect } from 'react';
import type { IdWidoku } from '../scena/kadr.ts';
import { naEkranieStrop } from '../stan/dokument.ts';
import { zakonczGestTeczki, zmienTeczke } from '../stan/teczka.ts';
import { useWidok } from '../stan/widok.ts';
import { przerwijGest } from './gesty.ts';
import { przelaczSile } from './KolumnaRzutu.tsx';
import { otworzElement } from './otworz.ts';
import { usunElement } from './polaczenia.ts';
import { odznacz, strop, ustaw } from './stan.ts';
import { patrzNaStrop } from './Widok.tsx';

const KIERUNEK: Partial<Record<string, IdWidoku>> = { Digit0: 'start', Digit1: 'bok', Digit2: 'przod', Digit3: 'gora' };
const wPolu = (cel: EventTarget | null): boolean => cel instanceof Element && cel.closest('input:not([type="checkbox"], [type="radio"]), textarea, select, [role="combobox"], [role="listbox"], [role="menu"], [role="dialog"]') !== null;

/** Esc cofa po jednym poziomie: gest, siła albo zaznaczenie, otwarta grupa. */
function zamknij(): boolean {
  const { sila, zaznaczona, otwarte } = strop();
  if (przerwijGest()) return true;
  if (sila || zaznaczona) odznacz();
  else if (otwarte) ustaw({ otwarte: null });
  else return false;
  return true;
}

function klawisz(e: KeyboardEvent): void {
  if (!naEkranieStrop() || useWidok.getState().strona !== 'belka' || wPolu(e.target) || e.defaultPrevented) return;
  const zrobione = () => { e.preventDefault(); e.stopPropagation(); };
  // Prawy pasek zamyka się pierwszy, tak jak wszędzie.
  if (e.key === 'Escape') return useWidok.getState().panel === null && zamknij() ? zrobione() : undefined;
  if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
  const kierunek = KIERUNEK[e.code];
  const { zaznaczona, otwarte } = strop();
  const naObrazie = e.target instanceof HTMLElement && e.target.closest('button, [role="slider"]') === null;
  if (kierunek) patrzNaStrop(kierunek);
  else if (e.key.toLowerCase() === 's' && useWidok.getState().widok === '3d') przelaczSile();
  else if (e.key.toLowerCase() === 'p' && useWidok.getState().widok === '3d') ustaw({ otwarte: otwarte ? null : 'sily' });
  else if (e.key === 'Enter' && zaznaczona && naObrazie) otworzElement(zaznaczona.element, zaznaczona.nr);
  else if ((e.key === 'Delete' || e.key === 'Backspace') && zaznaczona) { zmienTeczke((t) => usunElement(t, zaznaczona.element)); zakonczGestTeczki(); odznacz(); }
  else return;
  zrobione();
}

export function useKlawisze(): void {
  useEffect(() => {
    // Przed skrótami powłoki, bo Esc najpierw zdejmuje to, co jest na rysunku.
    window.addEventListener('keydown', klawisz, true);
    return () => window.removeEventListener('keydown', klawisz, true);
  }, []);
}
