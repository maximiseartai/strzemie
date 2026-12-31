/** Wartości obciążeń i nazwy podpór przypięte do bryły. Zarazem dostęp do nich z klawiatury. */
import { type KeyboardEvent, useLayoutEffect, useRef } from 'react';
import type { Zaznaczenie } from '../stan/widok.ts';
import type { Vector3 } from 'three';
import { PISMO, szerokoscTekstu } from '../ui/etykiety.ts';
import { rozstawPodpisy } from './etykiety.ts';
import type { Zaslonieta } from './kadr.ts';
import type { Most, PoleEtykiety } from './most.ts';
import type { MiejsceEtykiety } from './obciazenia.ts';
import css from './scena.module.css';
import { naEkran } from './wskazanie.ts';
import type { PodpisWykresu } from './wykres.ts';
import { zKropka } from '@strzemie/silnik/zapis';

/** `--t-2` z tokenów. W wąskim obrazie podpisy są mniejsze, bo zabierają belce szerokość. */
const PISMO_TRESCI = 16;
const WASKI = 560;
const BEZ_ELEMENTU = -1;
/** Kółko uchwytu przekroju z odstępem, px. */
const POLE_UCHWYTU = 32;
const PRZESUWAJACE = new Set(['ArrowLeft', 'ArrowRight', 'Home', 'End']);
const OBRACAJACE = new Set(['ArrowUp', 'ArrowDown']);
/** Tyle strzałki pod jej podpisem ma zostać widoczne, px. */
const STRZALKA = { szerokosc: 10, wysokosc: 56 } as const;
/** Rzecz, która odstaje prosto w stronę kamery, jest na obrazie kropką i podpis nie ma przy czym stać. */
const NA_WPROST = 0.95;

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
  /** W którą stronę rzecz odstaje od belki. Brak = w górę albo w dół. */
  ku?: Vector3 | undefined;
}

interface Props {
  most: Most;
  etykiety: readonly Etykieta[];
  L: number;
  onFokus: (z: Zaznaczenie) => void;
  onOtworz: (z: Zaznaczenie) => void;
  onPrzesun: ((z: Zaznaczenie, x: number, koniec: boolean) => void) | null;
  /** Obraca obciążenie wokół belki o krok w górę albo w dół. */
  onObroc: ((z: Zaznaczenie, krok: number, koniec: boolean) => void) | null;
  /** Największe wartości wykresu na bryle. Ustępują miejsca obciążeniom i niczego się za nie nie chwyta. */
  wyniki: readonly PodpisWykresu[];
  /** Miejsce, pod którym wisi uchwyt przekroju. */
  uchwyt: () => Vector3 | null;
  /** Paski leżące na obrazie. Pod nimi podpisu nie byłoby widać. */
  zaslonieta: Zaslonieta;
}

export function Etykiety({ most, etykiety, L, onFokus, onOtworz, onPrzesun, onObroc, wyniki, uchwyt, zaslonieta }: Props) {
  const warstwa = useRef<HTMLDivElement>(null);
  const biezace = useRef({ etykiety, wyniki, uchwyt, zaslonieta });
  useLayoutEffect(() => {
    biezace.current = { etykiety, wyniki, uchwyt, zaslonieta };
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
      const [kx, ky, kz] = [8, 9, 10].map((i) => kamera.matrixWorld.elements[i]!) as [number, number, number];
      const zBoku = Math.abs(kz) >= 0.3;
      const widac = (ku: Vector3 | undefined) => (ku ? Math.abs(ku.x * kx + ku.y * ky + ku.z * kz) < NA_WPROST * ku.length() && Math.abs(kx) < NA_WPROST : zBoku);
      const naObrazie = (miejsca: readonly MiejsceEtykiety[]) => miejsca.map(({ punkt, strona }) => ({ ...naEkran(punkt, kamera, szer, wys), strona }));
      const szerokosc = (tekst: string) => Math.ceil(szerokoscTekstu(tekst, pismo)) + 8;
      const pod = biezace.current.wyniki.length > 0 ? biezace.current.uchwyt() : null;
      const u = pod && naEkran(pod, kamera, szer, wys);
      const omija = u ? [{ lewa: u.x - POLE_UCHWYTU / 2, gora: u.y + 4, szerokosc: POLE_UCHWYTU, wysokosc: POLE_UCHWYTU }] : [];
      const etykietyNaObrazie = biezace.current.etykiety.map((e) => ({ e, miejsca: naObrazie(e.miejsca()) }));
      // Siła ma jedno miejsce na podpis, nad swoją strzałką, a obciążenie rozłożone kilka do wyboru.
      const strzalki = etykietyNaObrazie.flatMap(({ e, miejsca: [m, inne] }) => (m && !inne && m.strona === 'nad' && widac(e.ku) ? [{ lewa: m.x - STRZALKA.szerokosc / 2, gora: m.y, ...STRZALKA }] : []));
      const pola = rozstawPodpisy([
        ...etykietyNaObrazie.map(({ e, miejsca }) => ({
          element: e.element, szerokosc: szerokosc(e.tekst), aktywny: e.aktywna, ukryty: e.cicha || !widac(e.ku) || !e.lezy(), miejsca, ...(miejsca.length > 1 ? { woliOminac: strzalki } : {}),
        })),
        ...biezace.current.wyniki.map((e) => ({ element: BEZ_ELEMENTU, szerokosc: szerokosc(e.tekst), aktywny: false, omija, ukryty: !widac(e.ku), miejsca: naObrazie(e.miejsca()) })),
      ], szer, wys, biezace.current.zaslonieta);
      const wezly = el.children as HTMLCollectionOf<HTMLElement>;
      pola.forEach((p, i) => {
        const wezel = wezly[i];
        if (!wezel) return;
        wezel.toggleAttribute('data-widoczna', p !== null);
        if (p) wezel.style.transform = `translate(${zKropka(p.lewa)}px, ${zKropka(p.gora)}px)`;
      });
      most.etykiety = pola.filter((p) => p !== null && p.element !== BEZ_ELEMENTU) as PoleEtykiety[];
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
    else if (OBRACAJACE.has(e.key) && onObroc && q.z.rodzaj === 'obciazenie') onObroc(q.z, (e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 45 : e.altKey ? 1 : 5), false);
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
          onFocus={() => onFokus(q.z)} onKeyDown={(e) => klawisz(e, q)} onKeyUp={(e) => {
            if (PRZESUWAJACE.has(e.key)) onPrzesun?.(q.z, q.x, true);
            else if (OBRACAJACE.has(e.key)) onObroc?.(q.z, 0, true);
          }}
        >
          {q.tekst}
        </div>
      ))}
      {wyniki.map((q, i) => <div key={i} className={css.etykieta} data-wynik="" aria-hidden>{q.tekst}</div>)}
    </div>
  );
}
