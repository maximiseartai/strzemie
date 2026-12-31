import { describe, expect, it } from 'vitest';
import { p, policz, PRZEGUB, uklad, UTWIERDZENIE, w, WALEK } from '../../uklady/testy/pomoc.ts';
import { rownaniaReakcji, sprawdzenieReakcji, stopienNiewyznaczalnosci } from '../src/index.ts';
import { rachunek } from '@strzemie/uklady';

const WOLNY = { koniecDo: { obrot: 'wolny' } } as const;

const BOKIEM = { obrot: 90, koniecDo: { obrotWBok: 'wolny' } } as const;

const belkaGerbera = (przegub: typeof WOLNY | typeof BOKIEM) => uklad({
  wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 3, 0), w('C', 7, 0, WALEK)],
  prety: [p('AB', 'A', 'B', przegub), p('BC', 'B', 'C')],
  obciazenia: [{ rodzaj: 'sila', prety: ['BC'], x: 2, P: 12 }],
});

const trojprzegubowa = (przegub: typeof WOLNY | typeof BOKIEM) => uklad({
  wezly: [w('A', 0, 0, PRZEGUB), w('B', 0, 4), w('S', 3, 4), w('C', 6, 4), w('D', 6, 0, PRZEGUB)],
  prety: [p('AB', 'A', 'B'), p('BS', 'B', 'S', przegub), p('SC', 'S', 'C'), p('DC', 'D', 'C')],
  obciazenia: [{ rodzaj: 'silaWezla', wezel: 'B', P: 12, pochylenie: 90 }],
});

describe('przegub w płaszczyźnie rysunku, gdy przekrój leży na boku', () => {
  it.each([['belka przegubowa', belkaGerbera], ['rama trójprzegubowa', trojprzegubowa]])('%s: te same równania i ten sam wzór na stopień co przy zwykłym przekroju', (_, zbuduj) => {
    const [zwykly, naBoku] = [WOLNY, BOKIEM].map((przegub) => {
      const wynik = policz(zbuduj(przegub));
      const r = rachunek(wynik, [1]);

      return { stopien: stopienNiewyznaczalnosci(wynik, 'poznan'), rownania: rownaniaReakcji(r)?.map((q) => `${q.suma}: ${q.rozpisane}`), suma: sprawdzenieReakcji(r) };
    });

    expect(zwykly!.rownania).toBeDefined();
    expect(zwykly!.stopien?.wynik).toBe(0);
    expect(naBoku).toEqual(zwykly);
  });
});
