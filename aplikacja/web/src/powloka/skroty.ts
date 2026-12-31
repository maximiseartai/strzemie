/** Skróty działające na całej stronie. */
import { useDroga, wrocWDrodze } from '../droga/stan.ts';
import { useEffect } from 'react';
import { zapisz } from '../api/zapis.ts';
import { usun, zmienRaz } from '../dane/edycja.ts';
import { usun as usunKlocek, useKlocki, zaznacz as zaznaczKlocek } from '../klocki/stan.ts';
import { naEkraniePowierzchnia, naEkranieStrop, naEkranieUklad } from '../stan/dokument.ts';
import { usePowierzchnia } from '../stan/powierzchnia.ts';
import { useProjekt } from '../stan/projekt.ts';
import { useTeczka } from '../stan/teczka.ts';
import { useUklad, wrocDoStropu, zamknijPret } from '../stan/uklad.ts';
import type { IdWidoku } from '../scena/kadr.ts';
import { naBryle, otworz, otworzZakladke, pokazPanel, useWidok, zamknijPanel, zaznacz } from '../stan/widok.ts';
import { historia } from './historia.ts';
import { przelaczOba } from './Krawedz.tsx';
import { zakladkiNaEkranie } from './widoki.ts';

const MAC = /Mac|iP(hone|ad)/.test(navigator.platform);
export const SKROT = MAC
  ? { cofnij: '⌘Z', ponow: '⇧⌘Z', widok: '⌥' }
  : { cofnij: 'Ctrl+Z', ponow: 'Ctrl+Shift+Z', widok: 'Alt+' };
/** Te same cyfry stoją przy kierunkach w zakładce „Widok”. */
const KIERUNEK: Partial<Record<string, IdWidoku>> = { Digit0: 'start', Digit1: 'bok', Digit2: 'przod', Digit3: 'gora' };

const BEZ_TEKSTU = new Set(['checkbox', 'radio', 'button', 'range', 'file']);

/**
 * Pole, w którym klawisze należą do wpisywanego tekstu. Pole liczbowe z zatwierdzoną wartością nim nie jest:
 * po strzałce w górę użytkownik oczekuje, że cofnięcie przywróci belkę.
 */
export function piszeTekst(cel: EventTarget | null): boolean {
  if (cel instanceof HTMLTextAreaElement || (cel instanceof HTMLElement && cel.isContentEditable)) return true;
  if (!(cel instanceof HTMLInputElement) || BEZ_TEKSTU.has(cel.type)) return false;
  return cel.ariaRoleDescription !== 'Number field' || [useProjekt, useKlocki, useUklad, useTeczka, usePowierzchnia].some((s) => s.getState().gest !== null);
}

function klawisz(e: KeyboardEvent): void {
  const polecenie = (e.metaKey || e.ctrlKey) && !e.altKey;
  const litera = e.key.toLowerCase();
  if (polecenie && litera === 's') {
    e.preventDefault();
    void zapisz(true);
    return;
  }
  const wOknie = e.target instanceof Element && e.target.closest('[role="dialog"], [role="menu"], [role="listbox"]') !== null;
  if (wOknie || piszeTekst(e.target)) return;
  if (e.key === 'Escape') {
    if (!e.defaultPrevented) zamknijNajblizsze();
    return;
  }
  if (!(e.target instanceof HTMLInputElement) && klawiszPaskow(e)) {
    e.preventDefault();
    return;
  }
  if (polecenie && (litera === 'z' || litera === 'y')) {
    e.preventDefault();
    if (e.shiftKey || litera === 'y') historia().ponow();
    else historia().cofnij();
  } else if (!e.metaKey && !e.ctrlKey && (e.key === 'Delete' || e.key === 'Backspace')) {
    const { zaznaczenie, strona } = useWidok.getState();
    if (strona === 'klocki') {
      const { zaznaczony } = useKlocki.getState();
      if (zaznaczony && !(e.target instanceof HTMLInputElement)) usunKlocek(zaznaczony);
      return;
    }
    if (rysunekCalosci() || !zaznaczenie || e.target instanceof HTMLInputElement) return;
    e.preventDefault();
    const przed = useProjekt.getState().projekt;
    zmienRaz((p) => usun(p, zaznaczenie));
    if (useProjekt.getState().projekt !== przed) zaznacz(null);
  }
}

/** Konstrukcja, strop, ściana i płyta mają własne zaznaczenie i własną kamerę. */
const rysunekCalosci = (): boolean => naEkranieUklad() || naEkranieStrop() || naEkraniePowierzchnia();

export const przelaczLewy = (): void => useWidok.setState((s) => ({ lewySchowany: !s.lewySchowany }));
/** Przycisk nazywa się „Widok”, więc zawsze otwiera tę zakładkę. */
export const przelaczPrawy = (): void => (useWidok.getState().panel === null ? pokazPanel('widok') : zamknijPanel());

/** Klawisze pasków, zakładek i kierunków. Czytamy miejsce klawisza, bo na części polskich układów nawiasy wymagają Alt, a na Macu Alt zmienia cyfry w znaki. */
function klawiszPaskow(e: KeyboardEvent): boolean {
  const polecenie = e.metaKey || e.ctrlKey;
  if (polecenie) {
    if (e.code !== 'Backslash' || e.altKey || e.shiftKey) return false;
    przelaczOba();
    return true;
  }
  if (e.code === 'BracketLeft') przelaczLewy();
  else if (e.code === 'BracketRight') przelaczPrawy();
  else if (e.altKey) {
    const zakladki = zakladkiNaEkranie(naEkraniePowierzchnia() ? 'powierzchnia' : naEkranieStrop() ? 'strop' : naEkranieUklad() ? 'konstrukcja' : 'belka');
    const zakladka = /^Digit[1-9]$/.test(e.code) ? zakladki[Number(e.code.slice(5)) - 1] : undefined;
    if (!zakladka) return false;
    otworzZakladke(zakladka.id);
  } else {
    const kierunek = KIERUNEK[e.code];
    const { strona, widok } = useWidok.getState();
    if (!kierunek || e.shiftKey || strona !== 'belka' || widok !== '3d' || rysunekCalosci()) return false;
    naBryle({ patrz: kierunek });
  }
  return true;
}

/** Esc cofa po jednym poziomie: najpierw prawy pasek, potem strona z menu, zaznaczenie, otwarta grupa i na końcu element otwarty z rysunku. */
function zamknijNajblizsze(): void {
  const { panel, strona, zaznaczenie, otwarte } = useWidok.getState();
  if (panel !== null) zamknijPanel();
  else if (strona === 'klocki' && useKlocki.getState().zaznaczony !== null) zaznaczKlocek(null);
  else if (strona !== 'belka') useWidok.setState({ strona: 'belka' });
  else if (useDroga.getState().otwarta) wrocWDrodze();
  else if (zaznaczenie !== null) zaznacz(null);
  else if (otwarte !== null) otworz(null);
  else if (useUklad.getState().pret) zamknijPret();
  else if (useUklad.getState().zeStropu) wrocDoStropu();
}

export function useSkroty(): void {
  useEffect(() => {
    window.addEventListener('keydown', klawisz);
    return () => window.removeEventListener('keydown', klawisz);
  }, []);
}
