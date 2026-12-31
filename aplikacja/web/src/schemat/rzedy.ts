import type { Obciazenie } from '@strzemie/silnik';
import { pochylenieObciazenia } from '@strzemie/edycja/kierunki';
import { wartosc } from './gest.ts';
import { wymagane } from '@strzemie/silnik/krotki';

export type Rozlozone = Extract<Obciazenie, { x1: number }>;

export interface Rzedy {
  tor: ReadonlyMap<string, number>;
  razem: { ids: readonly string[]; tor: number } | null;
  ile: number;
}

export interface OdcinekSumy {
  x1: number;
  x2: number;
  q1: number;
  q2: number;
}

export const wzdluzBelki = (o: Obciazenie): boolean => Math.abs(pochylenieObciazenia(o)) > 45;

const daSieZsumowac = (o: Rozlozone): boolean => o.rodzaj === 'liniowe' && !wzdluzBelki(o);

function najnizszeWolneTory(odcinki: readonly Rozlozone[]): number[] {
  const tory: number[] = [];
  odcinki.forEach((o, i) => {
    const zajete = new Set(odcinki.slice(0, i).flatMap((v, k) => (v.x1 < o.x2 && o.x1 < v.x2 ? [wymagane(tory[k], 'tor')] : [])));
    let tor = 0;

    while (zajete.has(tor)) tor++;
    tory.push(tor);
  });

  return tory;
}

export function rozlozRzedy(odcinki: readonly Rozlozone[], najwyzej: number, wybrane: string | null): Rzedy {
  const tory = najnizszeWolneTory(odcinki);
  const ile = Math.max(...tory, -1) + 1;
  const tor = new Map(odcinki.map((o, i) => [o.id, wymagane(tory[i], 'tor')]));

  if (ile <= najwyzej) return { tor, razem: null, ile };

  const torRazem = najwyzej - 1;
  const ostatniWlasny = torRazem - 1;
  const wybraneWchodzi = (tor.get(wybrane ?? '') ?? 0) > ostatniWlasny;
  const reszta: Rozlozone[] = [];
  const osobno: Rozlozone[] = [];

  for (const o of odcinki) {
    const swoj = wymagane(tor.get(o.id), 'tor');

    if (o.id === wybrane) tor.set(o.id, Math.min(swoj, ostatniWlasny));
    else if (swoj > ostatniWlasny || (swoj === ostatniWlasny && wybraneWchodzi)) (daSieZsumowac(o) ? reszta : osobno).push(o);
  }

  const razem = reszta.length > 1 ? { ids: reszta.map((o) => o.id), tor: torRazem } : null;

  for (const id of razem?.ids ?? []) tor.delete(id);
  const poza = razem ? osobno : [...reszta, ...osobno];
  const pierwszyWolny = razem ? torRazem + 1 : torRazem;
  najnizszeWolneTory(poza).forEach((t, i) => tor.set(wymagane(poza[i], 'poza kamery').id, pierwszyWolny + t));

  return { tor, razem, ile: Math.max(...tor.values(), razem ? torRazem : 0) + 1 };
}

function wartoscW(o: Rozlozone, x: number): number {
  const [a, b] = [wartosc(o, 'poczatek'), wartosc(o, 'koniec')];

  return a + ((b - a) * (x - o.x1)) / (o.x2 - o.x1);
}

export function zsumuj(czesci: readonly Rozlozone[]): OdcinekSumy[] {
  const miejsca = [...new Set(czesci.flatMap((o) => [o.x1, o.x2]))].toSorted((a, b) => a - b);

  return miejsca.slice(1).flatMap((x2, i) => {
    const x1 = wymagane(miejsca[i], 'miejsce');
    const tutaj = czesci.filter((o) => o.x1 <= x1 && o.x2 >= x2);
    const suma = (x: number) => tutaj.reduce((s, o) => s + wartoscW(o, x), 0);

    return tutaj.length ? [{ x1, x2, q1: suma(x1), q2: suma(x2) }] : [];
  });
}
