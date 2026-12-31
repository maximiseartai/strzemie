/** Skróty stropu. Cofanie i paski obsługuje powłoka. */
import { useEffect } from 'react';
import type { IdWidoku } from '../scena/kadr.ts';
import { naEkranieStrop } from '../stan/dokument.ts';
import { useTeczka, zakonczGestTeczki, zmienTeczke } from '../stan/teczka.ts';
import { useWidok } from '../stan/widok.ts';
import { przerwijGest } from './gesty.ts';
import { przelaczSile } from './KolumnaRzutu.tsx';
import { otworzElement } from './otworz.ts';
import { usunElement } from '@strzemie/edycja/polaczenia';
import { odznacz, silyStropu, strop, ustaw, zaznaczSztuke } from './stan.ts';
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

const GRUPA: Partial<Record<string, 'sily' | 'ogien'>> = { p: 'sily', o: 'ogien' };
const NASTEPNY: Partial<Record<string, 1 | -1>> = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };
/** Belka, słup albo stopa bez myszy: od góry stropu w dół i z powrotem. Płyta ma na rysunku siłę, a nie zaznaczenie. */
function zaznaczNastepny(krok: 1 | -1): void {
  const sily = silyStropu(useTeczka.getState().teczka!);
  if (!sily.ok) return;
  const sztuki = [...sily.sztuki.values()].map(({ sztuka }) => sztuka).filter((s) => s.element.rodzaj !== 'plyta');
  const { zaznaczona: z } = strop();
  const teraz = sztuki.findIndex((s) => s.element.id === z?.element && s.nr === z.nr);
  const s = sztuki[teraz < 0 ? (krok > 0 ? 0 : sztuki.length - 1) : (teraz + krok + sztuki.length) % sztuki.length];
  if (s) zaznaczSztuke({ element: s.element.id, nr: s.nr });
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
  const krok = NASTEPNY[e.key];
  if (kierunek) patrzNaStrop(kierunek);
  else if (krok && useWidok.getState().widok === '3d' && e.target instanceof HTMLElement && e.target.dataset['rysunek'] !== undefined) zaznaczNastepny(krok);
  else if (e.key.toLowerCase() === 's' && useWidok.getState().widok === '3d') przelaczSile();
  else if (GRUPA[e.key.toLowerCase()] && useWidok.getState().widok === '3d') { const grupa = GRUPA[e.key.toLowerCase()]!; ustaw({ otwarte: otwarte === grupa ? null : grupa }); }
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
