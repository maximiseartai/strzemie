import { useEffect } from 'react';
import { useDroga, zamknijDroge } from '../droga/stan.ts';
import type { IdWidoku } from '../scena/kadr.ts';
import { pretStalowyNaEkranie, useUklad, zamknijElement } from '../stan/uklad.ts';
import { useWidok } from '../stan/widok.ts';
import { wPolu } from '../ui/w-polu.ts';
import { patrz } from './kadr.ts';
import { stanStali, ustaw, type Grupa } from './stan.ts';

export const KLAWISZ = { rozpietosc: 'D', strop: 'O', uzytkowe: 'Q', profil: 'K', stal: 'M' } as const satisfies Record<Exclude<Grupa, 'warunki'>, string>;

const GRUPA = new Map(Object.entries(KLAWISZ).map(([g, k]) => [k.toLowerCase(), g as Grupa]));

const W_PRECIE: ReadonlySet<Grupa> = new Set(['profil', 'stal']);

const KIERUNEK = new Map<string, IdWidoku>([['Digit0', 'start'], ['Digit1', 'bok'], ['Digit2', 'przod'], ['Digit3', 'gora']]);

export function otworzGrupe(otwarte: Grupa | null): void {
  ustaw({ otwarte });

  if (otwarte === null) return;
  useWidok.setState({ lewySchowany: false });

  if (useDroga.getState().otwarta) zamknijDroge();
}

function zrob(e: KeyboardEvent): boolean {
  const { panel, widok } = useWidok.getState();
  const { otwarte } = stanStali();

  if (e.key === 'Escape') {
    if (panel !== null || useDroga.getState().otwarta) return false;

    if (otwarte !== null) ustaw({ otwarte: null });
    else if (pretStalowyNaEkranie(useUklad.getState()) !== null) zamknijElement();
    else return false;

    return true;
  }

  const kierunek = e.shiftKey ? undefined : KIERUNEK.get(e.code);

  if (kierunek && widok === '3d') {
    patrz(kierunek);

    return true;
  }

  const grupa = GRUPA.get(e.key.toLowerCase());

  if (!grupa || (pretStalowyNaEkranie(useUklad.getState()) !== null && !W_PRECIE.has(grupa))) return false;
  otworzGrupe(otwarte === grupa ? null : grupa);

  return true;
}

function klawisz(e: KeyboardEvent): void {
  if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || wPolu(e.target) || useWidok.getState().strona !== 'belka' || !zrob(e)) return;
  e.preventDefault();
  e.stopPropagation();
}

export function useKlawisze(): void {
  useEffect(() => {
    window.addEventListener('keydown', klawisz, { capture: true });

    return () => window.removeEventListener('keydown', klawisz, { capture: true });
  }, []);
}
