/** Zmiana projektu po przeciągnięciu obciążenia, podpory albo przegubu wzdłuż belki. */
import type { Obciazenie, Projekt } from '@strzemie/silnik';
import { ustawPodpore, ustawPrzegub } from '../dane/edycja.ts';
import type { Zaznaczenie } from '../stan/widok.ts';

const wZakresie = (v: number, od: number, do_: number) => Math.min(Math.max(v, od), do_);
/** Suma kroków siatki zostawia końcówki w rodzaju 2,3000000000000003. */
const czyste = (v: number) => Math.round(v * 1e4) / 1e4;

/** Punkt zaczepienia, który zmienia `przesunElement`. */
export function polozenieElementu(p: Projekt, z: Zaznaczenie): number | null {
  if (z.rodzaj === 'podpora') return p.belka.podpory.find((q) => q.id === z.id)?.x ?? null;
  if (z.rodzaj === 'przegub') return p.belka.przeguby?.find((g) => g.id === z.id)?.x ?? null;
  const o = p.obciazenia.find((q) => q.id === z.id);
  if (!o || o.rodzaj === 'temperatura') return null;
  return 'x1' in o ? o.x1 : o.x;
}

/** Zwraca ten sam projekt, gdy nic się nie ruszyło, więc nie powstaje krok cofania. `x` to nowe miejsce punktu zaczepienia: siły, momentu, pierwszej osi pojazdu albo początku obciążenia rozłożonego. */
export function przesunElement(p: Projekt, z: Zaznaczenie, x: number): Projekt {
  const nowy = przesuniety(p, z, x);
  return polozenieElementu(nowy, z) === polozenieElementu(p, z) ? p : nowy;
}

function przesuniety(p: Projekt, z: Zaznaczenie, x: number): Projekt {
  const L = p.belka.dlugosc;
  if (z.rodzaj === 'obciazenie') {
    return { ...p, obciazenia: p.obciazenia.map((o) => (o.id === z.id ? przesunObciazenie(o, x, L) : o)) };
  }
  if (z.rodzaj === 'podpora') return ustawPodpore(p, z.id, x);
  return z.rodzaj === 'przegub' ? ustawPrzegub(p, z.id, x) : p;
}

function przesunObciazenie(o: Obciazenie, x: number, L: number): Obciazenie {
  switch (o.rodzaj) {
    case 'liniowe':
    case 'skrecajace_liniowe': {
      const dl = o.x2 - o.x1;
      const x1 = czyste(wZakresie(x, 0, L - dl));
      return { ...o, x1, x2: czyste(x1 + dl) };
    }
    case 'sila':
    case 'moment':
    case 'skrecajacy':
    case 'pojazd':
      return { ...o, x: czyste(wZakresie(x, 0, L)) };
    case 'temperatura':
      return o;
    default:
      return o satisfies never;
  }
}
