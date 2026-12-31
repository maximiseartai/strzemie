import { afterEach, describe, expect, it, vi } from 'vitest';
import { OZNACZENIA, type Uczelnia } from '@strzemie/metody';
import { zapamietajOznaczenia, zapamietaneOznaczenia } from '../src/przemieszczenia/pamiec-oznaczen.ts';

const DOMYSLNE = { uczelnia: 'poznan', poprzeczna: 'T' };

function pamiec(poczatek: string | null = null): void {
  let zapisane = poczatek;

  vi.stubGlobal('localStorage', {
    getItem: () => zapisane,
    setItem: (_: string, v: string) => {
      zapisane = v;
    },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('zapamiętane oznaczenia', () => {
  it('każda uczelnia i litera siły poprzecznej wraca taka, jaką wybrano', () => {
    pamiec();

    for (const uczelnia of Object.keys(OZNACZENIA) as Uczelnia[]) {
      for (const poprzeczna of ['T', 'V'] as const) {
        zapamietajOznaczenia({ uczelnia, poprzeczna });
        expect(zapamietaneOznaczenia()).toEqual({ uczelnia, poprzeczna });
      }
    }
  });

  it.each([null, '', 'krakow T', 'poznan Q', 'toString T'])('zapis „%s” daje oznaczenia domyślne', (zapisane) => {
    pamiec(zapisane);
    expect(zapamietaneOznaczenia()).toEqual(DOMYSLNE);
  });

  it('bez dostępu do pamięci ekran działa dalej', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => { throw new Error('zablokowana'); },
      setItem: () => { throw new Error('zablokowana'); },
    });

    expect(zapamietaneOznaczenia()).toEqual(DOMYSLNE);
    expect(zapamietajOznaczenia({ uczelnia: 'wroclaw', poprzeczna: 'V' })).toBe(false);
  });
});
