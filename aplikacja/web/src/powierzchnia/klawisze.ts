/** Skróty rysunku ściany i płyty. Te same litery co w konstrukcji z prętów, a cofanie i paski obsługuje powłoka. */
import { useEffect } from 'react';
import type { IdWidoku } from '../scena/kadr.ts';
import { usePowierzchnia, zmienPowierzchnie } from '../stan/powierzchnia.ts';
import { useWidok } from '../stan/widok.ts';
import { useKamera } from '../uklad/kamera.ts';
import { domknij, postawRog } from './gesty.ts';
import { doCm, przesunOtwor, przesunWezel, usun, usunZKratownicy } from '@strzemie/edycja/powierzchnia';
import { rozmiesc } from './rozmieszczenie.ts';
import { ekran, odlozPioro, ustaw, zaznacz, type Narzedzie } from './stan.ts';
import { patrz } from './widok.ts';
import { otworzWpis, otworzWymiaryPiora } from './wpisy.ts';
import { kratownicaNaEkranie } from './wynik.ts';

export const KLAWISZ: Record<Narzedzie, string> = { obrys: 'R', podpora: 'U', sila: 'S', rozlozone: 'Q', pret: 'T' };
const NARZEDZIE = Object.fromEntries(Object.entries(KLAWISZ).map(([n, k]) => [k.toLowerCase(), n as Narzedzie]));
const KIERUNEK: Partial<Record<string, IdWidoku>> = { Digit0: 'start', Digit1: 'bok', Digit2: 'przod', Digit3: 'gora' };
const GRUPA = { k: 'ksztalt', m: 'materialy', o: 'obciazenia', d: 'podpory' } as const;
const RUCH: Partial<Record<string, readonly [number, number]>> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };

export function wybierzNarzedzie(narzedzie: Narzedzie | null): void {
  odlozPioro();
  ustaw({ narzedzie, zaznaczone: null, wskazane: null, wpis: null });
  // Rysuje się tylko na rysunku.
  if (narzedzie) useWidok.setState({ widok: '3d' });
}

export function usunZaznaczone(): void {
  const { zaznaczone: z } = ekran();
  if (!z || z.co === 'naroze') return;
  zmienPowierzchnie((p) => {
    if (z.co !== 'wezel' && z.co !== 'pret') return usun(p, z.id);
    const k = kratownicaNaEkranie(p);
    return k && p.praca === 'tarcza' ? { ...p, kratownica: usunZKratownicy(k, z.co, z.id) } : p;
  });
  zaznacz(null);
}

/** Zaznaczone okno i węzeł przesuwają się też strzałkami: 10 cm, z Shift 50 cm, z Alt 1 cm. */
function przesun(dx: number, dy: number): void {
  const { zaznaczone: z } = ekran();
  zmienPowierzchnie((p) => {
    const o = z?.co === 'otwor' ? p.otwory.find((v) => v.id === z.id) : undefined;
    if (o) return przesunOtwor(p, o, dx, dy);
    const k = z?.co === 'wezel' ? kratownicaNaEkranie(p) : null;
    const w = k?.wezly.find((v) => v.id === z!.id);
    return k && w && p.praca === 'tarcza' ? { ...p, kratownica: przesunWezel(p, k, w.id, { x: doCm(w.x + dx), y: doCm(w.y + dy) }) } : p;
  });
}

/** Esc cofa po jednym poziomie: rysowany kształt, zaznaczenie, narzędzie, grupa. */
function zamknij(): boolean {
  const { pioro, odWezla, zaznaczone, narzedzie, otwarte } = ekran();
  if (pioro.length > 0 || odWezla !== null) odlozPioro();
  else if (zaznaczone) zaznacz(null);
  else if (narzedzie) ustaw({ narzedzie: null });
  else if (otwarte) ustaw({ otwarte: null });
  else return false;
  return true;
}

const wPolu = (cel: EventTarget | null): boolean => cel instanceof Element && cel.closest('input:not([type="checkbox"], [type="radio"]), textarea, select, [role="combobox"], [role="listbox"], [role="menu"], [role="dialog"]') !== null;

function klawisz(e: KeyboardEvent): void {
  const { powierzchnia: p } = usePowierzchnia.getState();
  if (!p || wPolu(e.target) || e.defaultPrevented) return;
  const zrobione = () => { e.preventDefault(); e.stopPropagation(); };
  if (e.key === 'Escape') return useWidok.getState().panel === null && zamknij() ? zrobione() : undefined;
  if (e.metaKey || e.ctrlKey) return;
  const s = ekran();
  const ruch = RUCH[e.key];
  if (ruch && (s.zaznaczone?.co === 'otwor' || s.zaznaczone?.co === 'wezel') && !(e.target instanceof HTMLButtonElement)) {
    const o = e.shiftKey ? 0.5 : e.altKey ? 0.01 : 0.1;
    przesun(ruch[0] * o, ruch[1] * o);
    return zrobione();
  }
  if (e.altKey) return;
  if (e.key === 'Delete' || e.key === 'Backspace') {
    usunZaznaczone();
    return zrobione();
  }
  if (e.key === 'Enter' && s.pioro.length > 2 && !(e.target instanceof HTMLButtonElement)) {
    domknij(s.pioro);
    return zrobione();
  }
  if (/^[0-9,-]$/.test(e.key)) {
    if (s.zaznaczone?.co === 'obciazenie') {
      const podpis = rozmiesc(p, useKamera.getState(), false, null).podpisy.find((q) => q.klucz === s.zaznaczone!.id);
      if (podpis) otworzWpis(podpis, e.key);
      return zrobione();
    }
    const postaw = (a: number, b: number | null) => {
      const { pioro, cel } = ekran();
      const od = pioro.at(-1)!;
      if (b !== null) return postawRog({ x: doCm(od.x + a), y: doCm(od.y + b) });
      // Jedna liczba to długość krawędzi w stronę, w którą idzie kursor.
      const [dx, dy] = [(cel?.x ?? od.x + 1) - od.x, (cel?.y ?? od.y) - od.y];
      const poziomo = Math.abs(dx) >= Math.abs(dy);
      return postawRog({ x: poziomo ? doCm(od.x + Math.sign(dx || 1) * a) : od.x, y: poziomo ? od.y : doCm(od.y + Math.sign(dy || 1) * a) });
    };
    if (otworzWymiaryPiora(e.key, postaw)) return zrobione();
  }
  const kierunek = e.shiftKey ? undefined : KIERUNEK[e.code];
  if (kierunek) {
    patrz(kierunek);
    return zrobione();
  }
  const litera = e.key.toLowerCase();
  const narzedzie = NARZEDZIE[litera];
  if (narzedzie && (narzedzie !== 'pret' || s.pokaz === 'kratownica')) {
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
    return () => window.removeEventListener('keydown', klawisz, { capture: true });
  }, []);
}
