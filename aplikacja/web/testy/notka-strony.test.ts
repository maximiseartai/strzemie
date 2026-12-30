import { describe, expect, it } from 'vitest';
import { porcjeNaKartke, rozlozNaStrony, type ZmierzonaSekcja } from '../src/notka/strony.ts';

const sekcja = (klucz: string, kawalki: number[], reszta: Partial<ZmierzonaSekcja> = {}): ZmierzonaSekcja => ({ klucz, tytul: 30, kawalki, odNowejStrony: false, ...reszta });

describe('podział notki na kartki', () => {
  it('przenosi całą część, która się nie mieści, i liczy powtórzony tytuł', () => {
    // 30 + 400 + 400 = 830, trzecia część już nie wejdzie. Na drugiej kartce 30 + 400.
    expect(rozlozNaStrony([sekcja('a', [400, 400, 400])], 900)).toEqual([[{ klucz: 'a', od: 0, do: 2 }], [{ klucz: 'a', od: 2, do: 3 }]]);
  });
  it('nie zostawia tytułu samego na dole kartki', () => {
    expect(rozlozNaStrony([sekcja('a', [800]), sekcja('b', [100])], 900)).toEqual([[{ klucz: 'a', od: 0, do: 1 }], [{ klucz: 'b', od: 0, do: 1 }]]);
  });
  it('zaczyna sekcję od nowej kartki tylko wtedy, gdy bieżąca nie jest pusta', () => {
    const nowa = { odNowejStrony: true };
    expect(rozlozNaStrony([sekcja('a', [100], nowa), sekcja('b', [100], nowa), sekcja('c', [100])], 900))
      .toEqual([[{ klucz: 'a', od: 0, do: 1 }], [{ klucz: 'b', od: 0, do: 1 }, { klucz: 'c', od: 0, do: 1 }]]);
  });
  it('część wyższa od kartki dostaje własną i nie gubi następnych', () => {
    expect(rozlozNaStrony([sekcja('a', [100, 1200, 100])], 900).flat()).toEqual([{ klucz: 'a', od: 0, do: 1 }, { klucz: 'a', od: 1, do: 2 }, { klucz: 'a', od: 2, do: 3 }]);
  });
});

it('porcje wierszy o różnej wysokości mieszczą się na kartce, a zbyt wysoki wiersz stoi sam', () => {
  // 30 + 40 + 30 = 100 wypełnia kartkę dokładnie, 120 się na niej nie mieści.
  expect(porcjeNaKartke([30, 40, 30, 10, 120, 50], (h) => h, 100)).toEqual([[30, 40, 30], [10], [120], [50]]);
  expect(porcjeNaKartke([], () => 1, 100)).toEqual([]);
});
