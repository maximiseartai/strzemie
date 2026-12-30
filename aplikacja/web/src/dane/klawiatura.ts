/** Wpisywanie belki bez myszy: Enter prowadzi do następnego pola, a litera do grupy, której nazwa się od niej zaczyna. */
import { useEffect } from 'react';
import { flushSync } from 'react-dom';
import { otworz, useWidok, type GrupaDanych } from '../stan/widok.ts';

/** W tej kolejności stoją w panelu i tak prowadzi przez nie Enter. */
export const KOLEJNOSC: readonly GrupaDanych[] = ['belka', 'przekroj', 'materialy', 'zbrojenie', 'obciazenia'];
/** Pierwszą literę pokazuje dymek. Druga to dawna nazwa grupy i dalej działa. */
export const KLAWISZE_GRUPY: Record<GrupaDanych, readonly [string, string?]> = { belka: ['D', 'B'], przekroj: ['K', 'P'], materialy: ['M'], zbrojenie: ['Z'], obciazenia: ['O'] };

/** Dopiero po rozwinięciu grupy pole ma swoje miejsce i można do niego przewinąć. */
const ROZWIJANIE_MS = 240;

/** Pola, przez które prowadzi Enter. Średnicę wpisuje się razem z liczbą prętów albo rozstawem, więc jej lista ma tylko Tab. */
const pola = (grupa: Element): HTMLElement[] =>
  [...grupa.querySelectorAll<HTMLElement>('input, [role="combobox"]')]
    .filter((e) => e.tabIndex >= 0 && e.offsetParent !== null && !e.closest('[data-tylko-tab]') && (e as HTMLInputElement).type !== 'checkbox');

const grupaNaStronie = (id: GrupaDanych) => document.querySelector(`[data-grupa="${id}"]`);

/** Otwiera grupę i stawia kursor w jej pierwszym polu. */
export function przejdzDoGrupy(id: GrupaDanych): void {
  // Wartość z pola, które zaraz zniknie, musi najpierw trafić do belki.
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  if (useWidok.getState().otwarte !== id) flushSync(() => otworz(id));
  const grupa = grupaNaStronie(id);
  const cel = grupa && (pola(grupa)[0] ?? grupa.querySelector<HTMLElement>('[data-tresc] button'));
  cel?.focus({ preventScroll: true });
  setTimeout(() => cel?.scrollIntoView({ block: 'nearest' }), ROZWIJANIE_MS);
}

/** Następne pole w grupie, potem pierwsze w następnej grupie. Za ostatnim polem kursor znika. */
export function dalej(od: HTMLElement): void {
  const grupa = od.closest<HTMLElement>('[data-grupa]');
  if (!grupa) return od.blur();
  const nastepne = pola(grupa).find((p) => od.compareDocumentPosition(p) & Node.DOCUMENT_POSITION_FOLLOWING);
  if (nastepne) {
    nastepne.focus({ preventScroll: true });
    nastepne.scrollIntoView({ block: 'nearest' });
    return;
  }
  const kolejna = KOLEJNOSC[KOLEJNOSC.indexOf(grupa.dataset.grupa as GrupaDanych) + 1];
  if (kolejna) przejdzDoGrupy(kolejna);
  else od.blur();
}

const ZAJMUJE_LITERY = '[role="dialog"], [role="menu"], [role="listbox"], [role="slider"], textarea, [contenteditable="true"]';

/**
 * W polu liczbowym litera nic nie znaczy, więc prowadzi do grupy. W polu z tekstem należy do niego, a na liście tylko wtedy,
 * gdy ma ją któraś z opcji: „Z” na liście klas betonu otwiera Zbrojenie, ale „P” na liście stali może być częścią B500SP.
 */
function czekaNaLitere(cel: EventTarget | null, litera: string): boolean {
  if (!(cel instanceof Element)) return false;
  if (cel.closest(ZAJMUJE_LITERY)) return true;
  if (cel.closest('[role="combobox"]')) return cel.closest<HTMLElement>('[data-litery]')?.dataset.litery?.includes(litera) ?? true;
  return cel instanceof HTMLInputElement && cel.type === 'text' && cel.ariaRoleDescription !== 'Number field';
}

function literaGrupy(e: KeyboardEvent): void {
  if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing || useWidok.getState().strona !== 'belka') return;
  const litera = e.key.toUpperCase();
  const id = KOLEJNOSC.find((g) => KLAWISZE_GRUPY[g].includes(litera));
  if (!id || czekaNaLitere(e.target, litera)) return;
  e.preventDefault();
  e.stopPropagation();
  przejdzDoGrupy(id);
}

export function useKlawiszeGrup(): void {
  useEffect(() => {
    // Pole liczbowe zatrzymuje litery u siebie, więc trzeba je zobaczyć wcześniej.
    window.addEventListener('keydown', literaGrupy, { capture: true });
    return () => window.removeEventListener('keydown', literaGrupy, { capture: true });
  }, []);
}
