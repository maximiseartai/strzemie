import type { Pytanie } from './pytanie.ts';
import type { RodzajElementu } from './slad.ts';

const NA_OBRONIE = ['snieg', 'rygiel', 'slup', 'stopa'] as const satisfies readonly RodzajElementu[];

export const PYTAN_W_ROZMOWIE = { najmniej: 8, zwykle: 9 } as const;

const NA_ELEMENT = { snieg: 0, rygiel: 2, slup: 2, stopa: 2 } as const satisfies Record<RodzajElementu, number>;

const jestZmiana = (p: Pytanie): boolean => p.zmiana !== null;

const najwyzejZmian = (pytan: number): number => Math.floor(pytan / 2);

function wolnoDodac(p: Pytanie, wybrane: readonly Pytanie[], docelowo: number): boolean {
  if (wybrane.includes(p) || wybrane.length >= docelowo) return false;

  if (p.cwiczenie !== null && wybrane.some((q) => q.cwiczenie === p.cwiczenie)) return false;

  return !jestZmiana(p) || wybrane.filter(jestZmiana).length < najwyzejZmian(docelowo);
}

function odNajpilniejszych(pytania: readonly Pytanie[], rozmowy: readonly (readonly string[])[]): Pytanie[] {
  const ostatnio = (p: Pytanie): number => rozmowy.findLastIndex((r) => r.includes(p.id));

  return pytania.toSorted((a, b) => ostatnio(a) - ostatnio(b) || Number(b.rozumienie) - Number(a.rozumienie));
}

export function ulozRozmowe(pytania: readonly Pytanie[], rozmowy: readonly (readonly string[])[] = []): Pytanie[] {
  const kolejka = odNajpilniejszych(pytania, rozmowy);
  const docelowo = Math.min(PYTAN_W_ROZMOWIE.zwykle, pytania.length);
  const wybrane: Pytanie[] = [];

  for (const element of NA_OBRONIE) {
    for (const p of kolejka.filter((q) => q.element === element)) {
      if (wybrane.filter((q) => q.element === element).length < NA_ELEMENT[element] && wolnoDodac(p, wybrane, docelowo)) wybrane.push(p);
    }
  }

  for (const p of kolejka) if (wolnoDodac(p, wybrane, docelowo)) wybrane.push(p);

  while (wybrane.filter(jestZmiana).length > najwyzejZmian(wybrane.length)) wybrane.splice(wybrane.findLastIndex(jestZmiana), 1);

  return NA_OBRONIE.flatMap((element) => pytania.filter((p) => p.element === element && wybrane.includes(p)));
}
