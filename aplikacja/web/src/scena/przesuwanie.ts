/** Zmiana projektu po przeciągnięciu obciążenia lub podpory wzdłuż belki. */
import type { Obciazenie, Projekt } from '@strzemie/silnik';
import type { Zaznaczenie } from '../stan/widok.ts';

const MIN_ODSTEP_PODPOR = 0.1;
const wZakresie = (v: number, od: number, do_: number) => Math.min(Math.max(v, od), do_);
/** Suma kroków siatki zostawia końcówki w rodzaju 2,3000000000000003. */
const czyste = (v: number) => Math.round(v * 1e4) / 1e4;

/** Punkt zaczepienia, który zmienia `przesunElement`. */
export function polozenieElementu(p: Projekt, z: Zaznaczenie): number | null {
  if (z.rodzaj === 'podpora') return p.belka.podpory.find((q) => q.id === z.id)?.x ?? null;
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
  if (z.rodzaj !== 'podpora') return p;
  const ruszana = p.belka.podpory.find((q) => q.id === z.id);
  if (!ruszana) return p;
  // Podpora nie przeskakuje sąsiednich, bo zmieniłaby się kolejność przęseł w połowie ruchu.
  const inne = p.belka.podpory.filter((q) => q !== ruszana).map((q) => q.x);
  const od = Math.max(0, ...inne.filter((v) => v < ruszana.x).map((v) => v + MIN_ODSTEP_PODPOR));
  const do_ = Math.min(L, ...inne.filter((v) => v > ruszana.x).map((v) => v - MIN_ODSTEP_PODPOR));
  const nowe = czyste(wZakresie(x, od, do_));
  return { ...p, belka: { ...p.belka, podpory: p.belka.podpory.map((q) => (q === ruszana ? { ...q, x: nowe } : q)) } };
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
