/** Wspólny kursor x: linia, znacznik z klawiaturą i wskazywanie myszą lub palcem. Używają go schemat i wykresy. */
import { useSyncExternalStore, type KeyboardEvent, type PointerEvent, type RefObject } from 'react';
import { Pin } from 'lucide-react';
import { zJednostka } from '../format.ts';
import { najechanie } from '../gest/najechanie.ts';
import { nieZDymka } from '../gest/tutaj.ts';
import { chwyc } from '../gest/w-reku.ts';
import type { OsX } from '../os-x.ts';
import { useXPrzekroju } from '../stan/analiza.ts';
import { przypnijX, useWidok, wskazX } from '../stan/widok.ts';
import { NAJWEZSZY_PROGRAM } from './najwezszy-program.ts';
import { REM } from './rem.ts';
import css from './kursor.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

/** Ruch krótszy niż tyle pikseli to kliknięcie. */
export const PROG_RUCHU = 3;
const MAGNES_PX = 5;

export function useZapytanie(zapytanie: string): boolean {
  return useSyncExternalStore(
    (zmiana) => {
      const m = window.matchMedia(zapytanie);
      m.addEventListener('change', zmiana);
      return () => m.removeEventListener('change', zmiana);
    },
    () => window.matchMedia(zapytanie).matches,
    // Bez okna, czyli przy składaniu strony do tekstu, każde ekranowe pytanie ma odpowiedź „nie”.
    () => false,
  );
}

const naZmianeOkna = (zmiana: () => void) => {
  window.addEventListener('resize', zmiana);
  return () => window.removeEventListener('resize', zmiana);
};
/** Wymiary okna, px. */
export const useOkno = (): { szerokosc: number; wysokosc: number } => ({
  szerokosc: useSyncExternalStore(naZmianeOkna, () => Math.max(window.innerWidth, NAJWEZSZY_PROGRAM * REM), () => 0), wysokosc: useSyncExternalStore(naZmianeOkna, () => window.innerHeight, () => 0),
});

/** Zestaw wysokości z research/04 7.7: wysoki od 860 px okna. */
export const useWysokieOkno = (): boolean => useZapytanie('(min-height: 860px)');

/** Kursor zatrzymuje się co 10 mm, bo tyle pokazuje podpis, i trafia dokładnie w miejsca charakterystyczne. */
export function miejsceKursora(os: OsX, px: number, magnesy: readonly number[]): number {
  let najblizszy: number | null = null;
  let odleglosc = MAGNES_PX;
  for (const m of magnesy) {
    const d = Math.abs(os.doPx(m) - px);
    if (d < odleglosc) [najblizszy, odleglosc] = [m, d];
  }
  return najblizszy ?? Math.min(Math.round(os.doX(px) * 100) / 100, os.L);
}

const naRysunku = (e: PointerEvent): boolean => nieZDymka(e) && e.target instanceof Element && e.target.closest('button') === null;

/**
 * Najechanie wskazuje miejsce, klik przypina, klik w przypięte miejsce odpina, przeciągnięcie przesuwa przypięty kursor.
 * `obszar` to element, którego lewa krawędź jest początkiem osi. `onKlik` zastępuje przypinanie.
 */
export function useWskazywanie(
  os: OsX, obszar: RefObject<Element | null>, magnesy: readonly number[], znacznik: RefObject<HTMLElement | null>,
  onKlik?: (x: number) => void,
) {
  const miejsce = (e: Pick<PointerEvent, 'clientX'>): number => miejsceKursora(os, pxMyszy(e), magnesy);
  const pxMyszy = (e: Pick<PointerEvent, 'clientX'>): number => e.clientX - wymagane(obszar.current, 'element strony').getBoundingClientRect().left;

  const przypnijAlboOdepnij = (e: Pick<PointerEvent, 'clientX'>): void => {
    const { xPrzypiety } = useWidok.getState();
    przypnijX(xPrzypiety !== null && Math.abs(os.doPx(xPrzypiety) - pxMyszy(e)) <= MAGNES_PX ? null : miejsce(e));
  };

  return {
    ...najechanie((e) => {
      if (!naRysunku(e)) return;
      e.stopPropagation();
      wskazX(miejsce(e));
    }, () => wskazX(null)),
    onPointerDown(e: PointerEvent) {
      if (e.button !== 0 || !e.isPrimary || !naRysunku(e)) return;
      const { xPrzypiety } = useWidok.getState();
      znacznik.current?.focus({ preventScroll: true });

      chwyc(e.nativeEvent, e.currentTarget, 'kursor', () => ({
        rusz: (r) => {
          przypnijX(miejsce(r));
          wskazX(null);
        },
        pusc: (r, ruszyl) => {
          if (ruszyl) return;

          if (onKlik) onKlik(miejsce(r));
          else przypnijAlboOdepnij(r);
        },
        odwolaj: () => przypnijX(xPrzypiety),
      }));
    },
    // Domyślne naciśnięcie myszy zabrałoby fokus znacznikowi i zaznaczało tekst podpisów.
    onMouseDown: (e: { preventDefault: () => void }) => e.preventDefault(),
  };
}

interface PropsKursora {
  os: OsX;
  znacznik: RefObject<HTMLDivElement | null>;
  /** Wartości w tym miejscu, dla czytnika ekranu. */
  opis: (x: number) => string;
  /** Miejsce, do którego skacze klawisz M. */
  maksimum: () => number | null;
  /** Czy podpis z położeniem widać zawsze, a nie tylko z fokusem. */
  zawszePodpis?: boolean;
}

/** Linia i znacznik. Przy zmianie x przerysowuje się tylko ten komponent, wykresy pod nim nie. */
export function Kursor({ os, znacznik, opis, maksimum, zawszePodpis = false }: PropsKursora) {
  const x = useXPrzekroju();
  const wskazany = useWidok((s) => s.x !== null);
  const przypiety = useWidok((s) => s.xPrzypiety !== null);
  const px = os.doPx(x);
  const stan = wskazany ? 'wskazany' : przypiety ? 'przypiety' : 'spoczynek';

  const przesun = (nowe: number) => {
    przypnijX(Math.min(Math.max(Math.round(nowe * 1000) / 1000, 0), os.L));
    wskazX(null);
  };
  const klawisz = (e: KeyboardEvent) => {
    const krok = e.shiftKey ? 0.5 : e.altKey ? 0.01 : 0.05;
    if (e.key === 'ArrowLeft') przesun(x - krok);
    else if (e.key === 'ArrowRight') przesun(x + krok);
    else if (e.key === 'Home') przesun(0);
    else if (e.key === 'End') przesun(os.L);
    else if (e.key === 'm' || e.key === 'M') przesun(maksimum() ?? x);
    else if (e.key === 'Escape') {
      przypnijX(null);
      wskazX(null);
    } else return;
    e.preventDefault();
  };

  return (
    <div className={css.warstwa} data-stan={stan}>
      <div className={css.linia} style={{ transform: `translateX(${px}px)` }} />
      <div
        ref={znacznik}
        role="slider"
        tabIndex={0}
        aria-label="Kursor na belce"
        aria-valuemin={0}
        aria-valuemax={os.L}
        aria-valuenow={x}
        aria-valuetext={opis(x)}
        className={css.znacznik}
        data-zawsze={zawszePodpis || undefined}
        style={{ transform: `translateX(${Math.min(Math.max(px, 28), os.szerokosc - 28)}px) translateX(-50%)` }}
        onKeyDown={klawisz}
      >
        {przypiety ? <Pin size={10} strokeWidth={2.5} aria-hidden /> : null}
        {zJednostka(x, 'polozenie')}
      </div>
    </div>
  );
}
