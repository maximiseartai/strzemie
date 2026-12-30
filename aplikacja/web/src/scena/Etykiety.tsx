/** Wartości obciążeń i nazwy podpór przypięte do bryły. Zarazem dostęp do nich z klawiatury. */
import { type KeyboardEvent, useLayoutEffect, useRef } from 'react';
import type { Vector3 } from 'three';
import type { Zaznaczenie } from '../stan/widok.ts';
import { szerokoscTekstu } from '../ui/etykiety.ts';
import type { Most, PoleEtykiety } from './most.ts';
import css from './scena.module.css';
import { naEkran } from './wskazanie.ts';

const PISMO = 14;
const WYSOKOSC = 22;
const ODSTEP = 2;
const PRZESUWAJACE = new Set(['ArrowLeft', 'ArrowRight', 'Home', 'End']);

export interface Etykieta {
  /** Numer w `elementy`. */
  element: number;
  z: Zaznaczenie;
  tekst: string;
  punkt: Vector3;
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
    /** Gdy dwie etykiety się nakładają, zostaje aktywna, a potem ta, która jest wcześniej na liście. */
    const rozstaw = () => {
      const el = warstwa.current;
      const obraz = el?.offsetParent;
      if (!el || !obraz || !most.kamera) return;
      const [szer, wys] = [obraz.clientWidth, obraz.clientHeight];
      // Patrząc z góry albo wzdłuż belki, wartości zasłaniałyby przekrój.
      const zBoku = Math.abs(most.kamera.matrixWorld.elements[10]!) >= 0.3;
      const lista = biezace.current;
      const zajete: PoleEtykiety[] = [];
      const wezly = el.children as HTMLCollectionOf<HTMLElement>;
      const kolejno = lista.map((_, i) => i).sort((a, b) => Number(lista[b]!.aktywna) - Number(lista[a]!.aktywna) || a - b);
      for (const i of kolejno) {
        const e = lista[i]!;
        const wezel = wezly[i];
        if (!wezel) continue;
        const p = naEkran(e.punkt, most.kamera, szer, wys);
        const szerokosc = szerokoscTekstu(e.tekst, PISMO) + 12;
        const lewa = Math.min(Math.max(p.x - szerokosc / 2, 4), szer - szerokosc - 4);
        const gora = Math.min(Math.max(p.y - WYSOKOSC / 2, 4), wys - WYSOKOSC - 4);
        const wKadrze = p.x > 0 && p.x < szer && p.y > -WYSOKOSC && p.y < wys;
        const wolne = zajete.every((q) => lewa > q.lewa + q.szerokosc + ODSTEP || q.lewa > lewa + szerokosc + ODSTEP
          || gora > q.gora + q.wysokosc + ODSTEP || q.gora > gora + WYSOKOSC + ODSTEP);
        const widoczna = wKadrze && (e.aktywna || (!e.cicha && zBoku && wolne));
        wezel.style.transform = `translate(${lewa.toFixed(1)}px, ${gora.toFixed(1)}px)`;
        wezel.toggleAttribute('data-widoczna', widoczna);
        if (widoczna) zajete.push({ element: e.element, lewa, gora, szerokosc, wysokosc: WYSOKOSC });
      }
      most.etykiety = zajete;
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
    <div ref={warstwa} className={css.etykiety}>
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
