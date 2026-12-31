/** Szczyt momentu nad podporą pośrednią: wykres z osi, linią przerywaną, i dwie podpisane liczby, w osi i ta, na którą wymiaruje się belkę. */
import { liczba } from '../format.ts';
import type { OsX } from '../os-x.ts';
import { PISMO, szerokoscTekstu } from '../ui/etykiety.ts';
import type { DaneWykresu } from './serie.ts';
import { linia, type Skala } from './sciezki.ts';
import { element, wymagane } from '@strzemie/silnik/krotki';

export interface PodpisPodpory {
  /** Lewy brzeg i środek wiersza, px. */
  x: number;
  y: number;
  szer: number;
  nazwa: string;
  liczba: string;
  /** Ta liczba idzie do warunku. */
  glowny: boolean;
}

/** Wykres sprzed ścięcia, tylko na szerokości podpór. */
export function sciezkaWOsi({ x, nadPodporami }: { x: DaneWykresu['x']; nadPodporami?: DaneWykresu['nadPodporami'] | undefined }, px: Skala, py: Skala): string {
  if (!nadPodporami) return '';
  const { MminWOsi, podpory } = nadPodporami;
  return linia(x, MminWOsi.map((v, i) => (podpory.some((p) => wymagane(x[i], 'położenie') >= p.od - 1e-9 && wymagane(x[i], 'położenie') <= p.do + 1e-9) ? v : Number.NaN)), px, py);
}

const WIERSZ = 16;
const ODSTEP = 6;

/** Podpisy stoją obok szczytu, za ramieniem przesuniętej obwiedni. Nad podporą, przy której się nie mieszczą, nie ma ich wcale, a liczbę podaje kursor. */
export function podpisyNadPodporami(dane: DaneWykresu, os: OsX, py: Skala, wysokosc: number): PodpisPodpory[] {
  const { x, nadPodporami, przesunieta } = dane;
  if (!nadPodporami) return [];
  const najwiekszy = Math.max(...nadPodporami.podpory.map((p) => p.wOsi));
  const zajete: { od: number; do: number }[] = [];
  return nadPodporami.podpory.toSorted((a, b) => b.wOsi - a.wOsi || a.x - b.x).flatMap((p): PodpisPodpory[] => {
    if (p.wOsi < 0.05 * najwiekszy || p.wOsi === 0) return [];
    const wiersze = [
      { nazwa: 'w osi', liczba: liczba(-p.wOsi, 'moment'), glowny: false },
      { nazwa: p.zasada === 'lico' ? 'w licu' : 'ścięty', liczba: liczba(-p.przyjety, 'moment'), glowny: true },
    ];
    const szer = Math.max(...wiersze.map((w) => szerokoscTekstu(`${w.nazwa} ${w.liczba}`, PISMO) + 4));
    /** Gdzie przesunięta obwiednia zaczyna schodzić, licząc od lica. */
    const ramie = (znak: 1 | -1): number => {
      const lico = znak > 0 ? p.do : p.od;
      let i = znak > 0 ? x.findIndex((v) => v >= lico - 1e-9) : x.findLastIndex((v) => v <= lico + 1e-9);
      while (przesunieta && i + znak >= 0 && i + znak < x.length && -element(przesunieta.min, i) > 0.93 * p.przyjety) i += znak;
      return wymagane(x[i], 'położenie');
    };
    const [prawe, lewe] = [os.doPx(ramie(1)) + ODSTEP, os.doPx(ramie(-1)) - ODSTEP - szer];
    const poczatek = [prawe, lewe].find((v) => v >= os.doPx(0) && v + szer <= os.szerokosc - 4 && !zajete.some((z) => v < z.do + ODSTEP && v + szer > z.od - ODSTEP));
    if (poczatek === undefined) return [];
    zajete.push({ od: poczatek, do: poczatek + szer });
    // Wykres jest odwrócony, więc szczyt leży wyżej niż moment w licu. Zostaje między nimi miejsce na wiersz.
    const gora = Math.min(Math.max(py(-p.wOsi) + 2, 8), wysokosc - WIERSZ - 8);
    const dol = Math.max(py(-p.przyjety), gora + WIERSZ);
    return wiersze.map((w, k) => ({ ...w, x: poczatek, y: k === 0 ? gora : dol, szer }));
  });
}
