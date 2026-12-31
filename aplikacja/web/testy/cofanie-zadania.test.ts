import { expect, it } from 'vitest';

import { cofnijZadanie, otworzZadanie, ponowZadanie, usePrzemieszczenia, zmienZadanie } from '../src/przemieszczenia/stan.ts';
import { PRZYKLADY, type Zadanie } from '../src/przemieszczenia/zadania.ts';

const kopia = (): Zadanie | null => usePrzemieszczenia.getState().kopia;

it('cofnięcie pierwszej zmiany wraca do zadania z listy, a ponowienie oddaje zmianę', () => {
  const zadanie: Zadanie = { uklad: PRZYKLADY.belka.uklad(), temperatury: null };
  const zmienione: Zadanie = { ...zadanie, temperatury: { naZewnatrz: -20, wSrodku: 20, montaz: 10 } };

  otworzZadanie(usePrzemieszczenia.getState().zrodlo);
  zmienZadanie(zadanie, () => zmienione);
  expect(kopia()).toBe(zmienione);

  expect(cofnijZadanie()).toBe(true);
  expect(kopia()).toBeNull();
  expect(cofnijZadanie()).toBe(false);

  expect(ponowZadanie()).toBe(true);
  expect(kopia()).toBe(zmienione);
});
