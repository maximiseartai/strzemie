/** Skróty rysunku. Litery grup danych zostają jak w belce, a cofanie i paski obsługuje powłoka. */
import { useEffect } from 'react';
import { useUklad, zmienUklad } from '../stan/uklad.ts';
import { zamknijKlimat } from '../klimat/stan.ts';
import type { IdWidoku } from '../scena/kadr.ts';
import { useWidok } from '../stan/widok.ts';
import { useKamera } from '../kamera/ekran.ts';
import { zUkosa } from '../kamera/rzut.ts';
import { nastepnyTyp, usun, zespol, type Os } from '@strzemie/edycja/uklad';
import { ustawPodpore } from '@strzemie/edycja/podpory';
import { pretPod, traf } from './przyciaganie.ts';
import { otworzPretRamy } from './otworz.ts';
import { naKtorySchemat, odlozPioro, rysowanie, ustaw, zaznacz, type Narzedzie } from './stan.ts';
import { razemZeStropem } from '@strzemie/edycja/warstwy-rygla';
import { patrz } from './widok.ts';
import { otworzDlugosc, otworzMiejsce, otworzWartosc } from './wpisy.ts';
import { wPolu } from '../ui/w-polu.ts';
import { odlozNiesiona } from '../gest/w-reku.ts';
import { powielZaznaczone } from './kopia.ts';
import { kopiuj, wklej } from './schowek.ts';

export const KLAWISZ: Partial<Record<Narzedzie, string>> = { pret: 'R', podpora: 'U', przegub: 'G', sila: 'S', rozlozone: 'Q' };
const NARZEDZIE = Object.fromEntries(Object.entries(KLAWISZ).map(([n, k]) => [k.toLowerCase(), n as Narzedzie]));
const KIERUNEK: Partial<Record<string, IdWidoku>> = { Digit0: 'start', Digit1: 'bok', Digit2: 'przod', Digit3: 'gora' };
const BLOKADA: Partial<Record<string, Os>> = { ArrowRight: 'x', ArrowLeft: 'x', ArrowUp: 'y', ArrowDown: 'z' };
const GRUPA = { k: 'ksztalt', p: 'prety', o: 'obciazenia' } as const;

export function wybierzNarzedzie(narzedzie: Narzedzie | null): void {
  odlozNiesiona();
  odlozPioro();
  const { uklad } = useUklad.getState();
  // Obciążenie należy do schematu, więc obwiednia ustępuje temu, na który ono trafi.
  const schemat = uklad?.obwiednia && (narzedzie === 'sila' || narzedzie === 'rozlozone' || narzedzie === 'moment') ? naKtorySchemat(uklad) : undefined;
  ustaw({ narzedzie, zaznaczone: null, wpis: null, wskazane: null, ...(schemat !== undefined && { pokaz: { schemat } }) });
}

export function usunZaznaczone(): void {
  const { zaznaczone } = rysowanie();
  if (!zaznaczone) return;
  if (zaznaczone.co === 'lacznik') zmienUklad((u) => zespol(u, zaznaczone.ids[0]));
  else if (zaznaczone.co !== 'skrzyzowanie') zmienUklad((u) => usun(u, new Set<string>(zaznaczone.co === 'obciazenie' ? razemZeStropem(u, zaznaczone.ids[0]) : zaznaczone.ids)));
  zaznacz(null);
}
export const usunPodpory = (ids: readonly string[]): void => zmienUklad((u) => ustawPodpore(u, new Set(ids), null));

/** Esc cofa po jednym poziomie: ciąg prętów, zaznaczenie, narzędzie. */
function zamknij(): boolean {
  const { od, zaznaczone, narzedzie, otwarte, ostatni, pokaz } = rysowanie();
  if (useWidok.getState().widok === 'klimat') zamknijKlimat();
  else if (od) odlozPioro();
  else if (narzedzie === 'pret' && ostatni?.samZamkniety) ustaw({ ostatni: { ...ostatni, samZamkniety: false } });
  else if (zaznaczone) zaznacz(null);
  else if (narzedzie) ustaw({ narzedzie: null, blokada: null });
  else if (otwarte) ustaw({ otwarte: null });
  else if (typeof pokaz === 'object' && pokaz !== null) ustaw({ pokaz: null });
  else return false;
  return true;
}

function klawisz(e: KeyboardEvent): void {
  const { uklad, pret } = useUklad.getState();
  if (!uklad || pret || wPolu(e.target) || e.defaultPrevented) return;
  const zrobione = () => { e.preventDefault(); e.stopPropagation(); };
  const litera = e.key.toLowerCase();
  if (e.key === 'Escape') return zamknij() ? zrobione() : undefined;
  if ((e.metaKey || e.ctrlKey) && litera === 'a') {
    zaznacz({ co: 'wezly', ids: uklad.wezly.map((w) => w.id) });
    return zrobione();
  }
  if ((e.metaKey || e.ctrlKey) && litera === 'd' && useWidok.getState().widok !== 'klimat') {
    powielZaznaczone();

    return zrobione();
  }

  if (e.metaKey || e.ctrlKey || e.altKey || useWidok.getState().widok === 'klimat') return;
  const s = rysowanie();
  if (e.key === 'Delete' || e.key === 'Backspace') {
    usunZaznaczone();
    return zrobione();
  }

  if (e.key === 'Enter' && s.narzedzie === 'pret' && !(e.target instanceof HTMLButtonElement)) {
    otworzMiejsce();

    return zrobione();
  }
  // Na przycisku Enter i spacja należą do niego.
  if (e.key === 'Enter' && s.zaznaczone?.co === 'prety' && s.zaznaczone.ids.length === 1 && !(e.target instanceof HTMLButtonElement)) {
    otworzPretRamy(s.zaznaczone.ids[0]!);
    return zrobione();
  }
  // Zaraz po postawieniu siły albo pręta wystarczy wpisać liczbę. Dopiero gdy nie ma czego poprawiać, cyfra obraca widok.
  if (/^[0-9,-]$/.test(e.key)) {
    if (s.zaznaczone?.co === 'obciazenie' && !s.kopia) {
      otworzWartosc(s.zaznaczone.ids[0], e.key);
      return zrobione();
    }
    if (otworzDlugosc(e.key)) return zrobione();
  }
  const kierunek = e.shiftKey ? undefined : KIERUNEK[e.code];
  if (kierunek) {
    patrz(kierunek);
    return zrobione();
  }
  const os = BLOKADA[e.key];
  if (os && s.od) {
    const blokada = s.blokada === os ? null : os;
    ustaw({ blokada, cel: s.kursor ? traf(uklad, useKamera.getState(), s.kursor, { dotyk: false, od: s.od, blokada, plaszczyzna: s.plaszczyzna, poziom: s.poziom }) : s.cel });
    return zrobione();
  }
  if (litera === 't') {
    const id = s.zaznaczone?.co === 'prety' ? s.zaznaczone.ids[0] : s.kursor ? pretPod(uklad, useKamera.getState(), s.kursor, 14)?.id : undefined;
    if (id !== undefined) zmienUklad((u) => nastepnyTyp(u, id));
    return zrobione();
  }
  if (litera === 'n' && zUkosa(useKamera.getState())) {
    ustaw({ plaszczyzna: s.plaszczyzna === null ? 'y' : s.plaszczyzna === 'y' ? 'z' : s.plaszczyzna === 'z' ? 'x' : null });
    return zrobione();
  }
  const narzedzie = NARZEDZIE[litera];
  if (narzedzie) {
    wybierzNarzedzie(narzedzie);
    return zrobione();
  }
  if (litera in GRUPA) {
    const grupa = GRUPA[litera as keyof typeof GRUPA];
    ustaw({ otwarte: s.otwarte === grupa ? null : grupa });
    zrobione();
  }
}

export function useKlawisze(): void {
  useEffect(() => {
    window.addEventListener('keydown', klawisz, { capture: true });
    window.addEventListener('copy', kopiuj);
    window.addEventListener('paste', wklej);

    return () => {
      window.removeEventListener('keydown', klawisz, { capture: true });
      window.removeEventListener('copy', kopiuj);
      window.removeEventListener('paste', wklej);
    };
  }, []);
}
