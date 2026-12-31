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

  it('dzieli długą tabelę między wierszami i liczy nagłówek powtórzony na każdej kartce', () => {
    const wiersze = Array.from({ length: 10 }, () => 100);
    const tabela = sekcja('a', [1050], { wierszeTabel: new Map([[0, wiersze]]) });

    expect(rozlozNaStrony([tabela], 500)).toEqual([
      [{ klucz: 'a', od: 0, do: 1, doWiersza: 4 }], [{ klucz: 'a', od: 0, do: 1, odWiersza: 4, doWiersza: 8 }], [{ klucz: 'a', od: 0, do: 1, odWiersza: 8 }],
    ]);
  });

  it('sekcja w całości dokleja się do kartki, na której się mieści, a inaczej idzie cała na następną', () => {
    const koniec = (wysokosci: number[]) => sekcja('b', wysokosci, { wCalosci: true });

    expect(rozlozNaStrony([sekcja('a', [200]), koniec([100, 100])], 500)).toHaveLength(1);
    expect(rozlozNaStrony([sekcja('a', [300]), koniec([100, 200])], 500)).toEqual([[{ klucz: 'a', od: 0, do: 1 }], [{ klucz: 'b', od: 0, do: 2 }]]);
    expect(rozlozNaStrony([sekcja('a', [300]), koniec([100, 300, 300])], 500)[0]).toHaveLength(2);
  });

  it('po tabeli podzielonej na kartki idzie dalej na tej samej kartce', () => {
    const tabela = sekcja('a', [100, 650, 100], { wierszeTabel: new Map([[1, [200, 200, 200]]]) });

    expect(rozlozNaStrony([tabela], 500)).toEqual([[{ klucz: 'a', od: 0, do: 2, doWiersza: 1 }], [{ klucz: 'a', od: 1, do: 2, odWiersza: 1 }], [{ klucz: 'a', od: 2, do: 3 }]]);
  });

  it('każdy wiersz stoi na dokładnie jednej kartce, a żadna kartka się nie przelewa', () => {
    for (let ziarno = 1; ziarno <= 200; ziarno++) {
      const los = (n: number) => ((ziarno * 7919 + n * 104729) % 97) / 97;
      const wiersze = Array.from({ length: 1 + Math.floor(los(1) * 60) }, (_, i) => 18 + Math.floor(los(i + 2) * 40));
      const [przed, po, naglowek, tytul, H] = [los(90) * 700, los(91) * 700, 60, 40, 960];
      const calosc = naglowek + wiersze.reduce((a, b) => a + b, 0);
      const strony = rozlozNaStrony([{ klucz: 'a', tytul, kawalki: [przed, calosc, po], odNowejStrony: false, wierszeTabel: new Map([[1, wiersze]]) }], H);
      const zakresy = strony.flat().filter((f) => f.od <= 1 && f.do > 1).map((f) => [f.od === 1 ? (f.odWiersza ?? 0) : 0, f.do === 2 ? (f.doWiersza ?? wiersze.length) : wiersze.length] as const);

      expect(zakresy.flatMap(([a, b]) => Array.from({ length: b - a }, (_, i) => a + i))).toEqual(wiersze.map((_, i) => i));

      for (const [i, strona] of strony.entries()) {
        const f = strona[0]!;
        const [od, dokad] = f.od <= 1 && f.do > 1 ? zakresy[strony.slice(0, i).filter((s) => s[0]!.od <= 1 && s[0]!.do > 1).length]! : [0, 0];
        const zajete = tytul + (f.od === 0 ? przed : 0) + (dokad > od ? naglowek + wiersze.slice(od, dokad).reduce((a, b) => a + b, 0) : 0) + (f.do === 3 ? po : 0);

        expect(zajete).toBeLessThanOrEqual(H + 8);
      }
    }
  });
});

it('porcje wierszy o różnej wysokości mieszczą się na kartce, a zbyt wysoki wiersz stoi sam', () => {
  // 30 + 40 + 30 = 100 wypełnia kartkę dokładnie, 120 się na niej nie mieści.
  expect(porcjeNaKartke([30, 40, 30, 10, 120, 50], (h) => h, 100)).toEqual([[30, 40, 30], [10], [120], [50]]);
  expect(porcjeNaKartke([], () => 1, 100)).toEqual([]);
});
