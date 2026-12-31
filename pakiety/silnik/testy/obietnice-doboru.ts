import { expect } from 'vitest';

import type { Dobor } from '../src/dobor/index.ts';
import type { Projekt } from '../src/index.ts';
import { wykazStali } from '../src/wykaz/pozycje.ts';

import { policz } from './pomoc.ts';

const policzone = new WeakMap<Projekt, ReturnType<typeof policz>>();

function policzRaz(projekt: Projekt): ReturnType<typeof policz> {
  const wynik = policzone.get(projekt) ?? policz(projekt);

  policzone.set(projekt, wynik);

  return wynik;
}

export const przekroczone = (projekt: Projekt): string[] => policz(projekt).analiza.sprawdzenia.flatMap((s) => (s.status === 'przekroczone' ? [s.id] : []));

const przekroczoneRaz = (projekt: Projekt): string[] => policzRaz(projekt).analiza.sprawdzenia.flatMap((s) => (s.status === 'przekroczone' ? [s.id] : []));

const masaStali = (projekt: Projekt): number => wykazStali(projekt, { ok: true, ...policzRaz(projekt) }).masa;

export function sprawdzObietnice(projekt: Projekt, dobor: Dobor, opis = ''): void {
  expect(dobor.propozycje.length, opis).toBeLessThanOrEqual(3);

  const zle = przekroczoneRaz(projekt);

  expect(dobor.przekroczone.map((s) => s.id), opis).toEqual(zle);

  for (const propozycja of dobor.propozycje) {
    const zostalo = przekroczoneRaz(propozycja.projekt);

    const gdzie = `${opis} ${propozycja.zdanie}`;

    expect(propozycja.pozostale.map((s) => s.id), gdzie).toEqual(zostalo);
    expect(zostalo.length, `naprawia co najmniej jeden warunek: ${gdzie}`).toBeLessThan(zle.length);

    for (const id of zostalo) {
      expect(zle, `nie psuje żadnego innego: ${gdzie}`).toContain(id);
    }

    expect(propozycja.zmiany.length, gdzie).toBeGreaterThan(0);

    for (const zmiana of propozycja.zmiany) {
      expect(zmiana.naprawia.length, `${gdzie} ${zmiana.opis}`).toBeGreaterThan(0);
    }

    expect(propozycja.stal.po, gdzie).toBeCloseTo(masaStali(propozycja.projekt), 9);
    expect(propozycja.stal.przed, gdzie).toBeCloseTo(masaStali(projekt), 9);

    for (const { id, przed, po } of propozycja.skutki) {
      expect([policzRaz(projekt).jedno(id).wytezenie, policzRaz(propozycja.projekt).jedno(id).wytezenie], `${gdzie} ${id}`).toEqual([przed, po]);
    }
  }
}
