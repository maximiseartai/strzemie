import { expect, it } from 'vitest';

import { otworzZadanie, usePrzemieszczenia, zmienZadanie } from '../src/przemieszczenia/stan.ts';
import { PRZYKLADY, type Zadanie } from '../src/przemieszczenia/zadania.ts';
import { useHistoriaZadania } from '../src/stan/historia-zadania.ts';

const { krok } = useHistoriaZadania.getState();

const kopia = (): Zadanie | null => usePrzemieszczenia.getState().kopia;

it('cofnięcie pierwszej zmiany wraca do zadania z listy, a ponowienie oddaje zmianę', () => {
  const zadanie: Zadanie = { uklad: PRZYKLADY.belka.uklad(), temperatury: null };
  const zmienione: Zadanie = { ...zadanie, temperatury: { naZewnatrz: -20, wSrodku: 20, montaz: 10 } };

  otworzZadanie(usePrzemieszczenia.getState().zrodlo);
  zmienZadanie(zadanie, () => zmienione);
  expect(kopia()).toBe(zmienione);

  expect(krok('cofnij')).toBe(true);
  expect(kopia()).toBeNull();
  expect(krok('cofnij')).toBe(false);

  expect(krok('ponow')).toBe(true);
  expect(kopia()).toBe(zmienione);
});
