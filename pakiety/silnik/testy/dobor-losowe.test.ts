import { describe, expect, it } from 'vitest';

import { dobierzZbrojenie } from '../src/dobor/index.ts';
import type { Projekt } from '../src/index.ts';

import { sprawdzObietnice } from './obietnice-doboru.ts';
import { belkaNaPodporach, liniowe, losowe, swobodna, wspornik } from './pomoc.ts';

const BELEK = 24;

const BELEK_W_TESCIE = 8;

const HANDLOWE_MM = [12, 14, 16, 20, 25, 28, 32];

const { miedzy, z, los } = losowe(77);

const zmien = (q: Projekt): void => {
  q.zbrojenie.prety[0]!.srednica = z([12, 16, 20]);
  q.zbrojenie.prety[1] = { ...q.zbrojenie.prety[1]!, liczba: 2, srednica: z([10, 12, 16]) };
  q.zbrojenie.strzemiona[0]!.rozstaw = z([150, 250, 400]);
  q.zbrojenie.otulina = z([15, 25, 30]);
};

function losowaBelka(): Projekt {
  const L = miedzy(4, 7);

  const obciazenia = (dlugosc: number) => [liniowe('g', 'G', miedzy(5, 25), 0, dlugosc), liniowe('q', 'A', miedzy(5, 20), 0, dlugosc)];

  if (los() < 0.2) {
    return wspornik(L / 3, obciazenia(L / 3), zmien);
  }

  return los() < 0.4 ? belkaNaPodporach([0, L, 2 * L], 2 * L, obciazenia(2 * L), zmien) : swobodna(L, obciazenia(L), zmien);
}

describe('losowe belki: każda propozycja robi to, co obiecuje, z prętów handlowych', () => {
  const belki = Array.from({ length: BELEK }, losowaBelka);

  let propozycji = 0;

  it.each([8, 16, 24])('do belki %i', (doIlu) => {
    const od = doIlu - BELEK_W_TESCIE;

    const porcja = belki.slice(od, doIlu);

    expect(porcja).toHaveLength(BELEK_W_TESCIE);

    for (const [i, belka] of porcja.entries()) {
      const dobor = dobierzZbrojenie(belka);

      sprawdzObietnice(belka, dobor, `belka ${od + i}`);
      propozycji += dobor.propozycje.length;

      for (const { projekt } of dobor.propozycje) {
        for (const { id, srednica } of projekt.zbrojenie.prety) {
          if (!belka.zbrojenie.prety.some((dawne) => dawne.id === id && dawne.srednica === srednica)) {
            expect(HANDLOWE_MM).toContain(srednica);
          }
        }
      }
    }
  });

  it('propozycji jest ponad 20', () => {
    expect(propozycji).toBeGreaterThan(20);
  });
});
