/** Wartości obciążeń i nazwy podpór przypięte do bryły. Zarazem dostęp do nich z klawiatury. */
import { type KeyboardEvent, useLayoutEffect, useRef } from 'react';
import type { Zaznaczenie } from '../stan/widok.ts';
import { PISMO, szerokoscTekstu } from '../ui/etykiety.ts';
import { rozstawPodpisy } from './etykiety.ts';
import type { Most } from './most.ts';
import type { MiejsceEtykiety } from './obciazenia.ts';
import css from './scena.module.css';
import { naEkran } from './wskazanie.ts';

/** `--t-2` z tokenów. W wąskim obrazie podpisy są mniejsze, bo zabierają belce szerokość. */
const PISMO_TRESCI = 16;
const WASKI = 560;
const PRZESUWAJACE = new Set(['ArrowLeft', 'ArrowRight', 'Home', 'End']);

export interface Etykieta {
  /** Numer w `elementy`. */
  element: number;
  z: Zaznaczenie;
  tekst: string;
  /** Od najlepszego. Czytane w każdej klatce, bo obciążenie może właśnie jechać razem z pękającą belką. */
  miejsca: () => readonly MiejsceEtykiety[];
  /** Fałsz, gdy obciążenie zsunęło się z belki. */
  lezy: () => boolean;
  /** Położenie na belce i jego opis dla czytnika ekranu. */
  x: number;
  opis: string;
  /** Wskazana, zaznaczona albo przesuwana. Zawsze widoczna i na wierzchu. */
  aktywna: boolean;
  /** Pokazuje się dopiero po wskazaniu albo z fokusem. */
  cicha: boolean;
}

interface Props {
  most: Most;
  etykiety: readonly Etykieta[];
  L: number;
  onFokus: (z: Zaznaczenie) => void;
  onOtworz: (z: Zaznaczenie) => void;
  onPrzesun: ((z: Zaznaczenie, x: number, koniec: boolean) => void) | null;
}

export function Etykiety({ most, etykiety, L, onFokus, onOtworz, onPrzesun }: Props) {
  const warstwa = useRef<HTMLDivElement>(null);
  const biezace = useRef(etykiety);
  useLayoutEffect(() => {
    biezace.current = etykiety;
  });
  useLayoutEffect(() => {
    const rozstaw = () => {
      const el = warstwa.current;
      const obraz = el?.offsetParent;
      if (!el || !obraz || !most.kamera) return;
      const { kamera } = most;
      const [szer, wys] = [obraz.clientWidth, obraz.clientHeight];
      const pismo = szer < WASKI ? PISMO : PISMO_TRESCI;
      el.toggleAttribute('data-waski', szer < WASKI);
      // Patrząc z góry albo wzdłuż belki, wartości zasłaniałyby przekrój.
      const zBoku = Math.abs(kamera.matrixWorld.elements[10]!) >= 0.3;
      const pola = rozstawPodpisy(biezace.current.map((e) => ({
        element: e.element, szerokosc: Math.ceil(szerokoscTekstu(e.tekst, pismo)) + 8, aktywny: e.aktywna, ukryty: e.cicha || !zBoku || !e.lezy(),
        miejsca: e.miejsca().map(({ punkt, strona }) => ({ ...naEkran(punkt, kamera, szer, wys), strona })),
      })), szer, wys);
      const wezly = el.children as HTMLCollectionOf<HTMLElement>;
      pola.forEach((p, i) => {
        const wezel = wezly[i];
        if (!wezel) return;
        wezel.toggleAttribute('data-widoczna', p !== null);
        if (p) wezel.style.transform = `translate(${p.lewa.toFixed(1)}px, ${p.gora.toFixed(1)}px)`;
      });
      most.etykiety = pola.filter((p) => p !== null);
    };
    most.nakladki.add(rozstaw);
    return () => void most.nakladki.delete(rozstaw);
  }, [most]);

  // Przytrzymana strzałka to jeden krok cofania, dlatego gest kończy dopiero puszczenie klawisza.
  const klawisz = (e: KeyboardEvent, q: Etykieta) => {
    const krok = e.shiftKey ? 0.5 : e.altKey ? 0.01 : 0.05;
    const nowe: Record<string, number> = { ArrowLeft: q.x - krok, ArrowRight: q.x + krok, Home: 0, End: L };
    const x = nowe[e.key];
    if (x !== undefined) onPrzesun?.(q.z, Math.round(x * 100) / 100, false);
    else if (e.key === 'Enter') onOtworz(q.z);
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
  return (
    <div ref={warstwa} className={css.etykiety} data-rysunek="">
      {etykiety.map((q, i) => (
        <div
          key={`${q.z.id}:${q.element}`} className={css.etykieta} data-aktywna={q.aktywna || undefined}
          // Pojazd ma etykietę na każdej osi, a przesuwa się go jako całość.
          role="slider" tabIndex={etykiety.findIndex((e) => e.z.id === q.z.id && e.z.rodzaj === q.z.rodzaj) === i ? 0 : -1}
          aria-label={q.opis} aria-valuemin={0} aria-valuemax={L} aria-valuenow={q.x} aria-valuetext={q.tekst}
          onFocus={() => onFokus(q.z)} onKeyDown={(e) => klawisz(e, q)} onKeyUp={(e) => { if (PRZESUWAJACE.has(e.key)) onPrzesun?.(q.z, q.x, true); }}
        >
          {q.tekst}
        </div>
      ))}
    </div>
  );
}
