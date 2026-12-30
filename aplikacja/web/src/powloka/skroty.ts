/** Skróty działające na całej stronie. */
import { useEffect } from 'react';
import { zapisz } from '../api/zapis.ts';
import { usun, zmienRaz } from '../dane/edycja.ts';
import { cofnij, ponow, useProjekt } from '../stan/projekt.ts';
import { otworz, useWidok, zamknijPanel, zaznacz } from '../stan/widok.ts';

const MAC = /Mac|iP(hone|ad)/.test(navigator.platform);
export const SKROT = MAC
  ? { cofnij: '⌘Z', ponow: '⇧⌘Z' }
  : { cofnij: 'Ctrl+Z', ponow: 'Ctrl+Shift+Z' };

const BEZ_TEKSTU = new Set(['checkbox', 'radio', 'button', 'range', 'file']);

/**
 * Pole, w którym klawisze należą do wpisywanego tekstu. Pole liczbowe z zatwierdzoną wartością nim nie jest:
 * po strzałce w górę użytkownik oczekuje, że cofnięcie przywróci belkę.
 */
function piszeTekst(cel: EventTarget | null): boolean {
  if (cel instanceof HTMLTextAreaElement || (cel instanceof HTMLElement && cel.isContentEditable)) return true;
  if (!(cel instanceof HTMLInputElement) || BEZ_TEKSTU.has(cel.type)) return false;
  return cel.ariaRoleDescription !== 'Number field' || useProjekt.getState().gest !== null;
}

function klawisz(e: KeyboardEvent): void {
  const polecenie = (e.metaKey || e.ctrlKey) && !e.altKey;
  const litera = e.key.toLowerCase();
  if (polecenie && litera === 's') {
    e.preventDefault();
    void zapisz();
    return;
  }
  const wOknie = e.target instanceof Element && e.target.closest('[role="dialog"], [role="menu"], [role="listbox"]') !== null;
  if (wOknie || piszeTekst(e.target)) return;
  if (e.key === 'Escape') {
    if (!e.defaultPrevented) zamknijNajblizsze();
    return;
  }
  if (polecenie && (litera === 'z' || litera === 'y')) {
    e.preventDefault();
    if (e.shiftKey || litera === 'y') ponow();
    else cofnij();
  } else if (!e.metaKey && !e.ctrlKey && (e.key === 'Delete' || e.key === 'Backspace')) {
    const { zaznaczenie } = useWidok.getState();
    if (!zaznaczenie || e.target instanceof HTMLInputElement) return;
    e.preventDefault();
    const przed = useProjekt.getState().projekt;
    zmienRaz((p) => usun(p, zaznaczenie));
    if (useProjekt.getState().projekt !== przed) zaznacz(null);
  }
}

/** Esc cofa po jednym poziomie: najpierw panel, potem zaznaczenie, na końcu otwarta grupa. */
function zamknijNajblizsze(): void {
  const { panel, zaznaczenie, otwarte } = useWidok.getState();
  if (panel !== null) zamknijPanel();
  else if (zaznaczenie !== null) zaznacz(null);
  else if (otwarte !== null) otworz(null);
}

export function useSkroty(): void {
  useEffect(() => {
    window.addEventListener('keydown', klawisz);
    return () => window.removeEventListener('keydown', klawisz);
  }, []);
}
