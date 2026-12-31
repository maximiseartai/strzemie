import { rygielRamy } from '@strzemie/edycja/rygiel';
import { zbudujZaczatek } from '@strzemie/edycja/zaczatki';
import { droga, Liczba, sladObliczen, zrodlaKroku } from '@strzemie/silnik';
import { describe, expect, it } from 'vitest';
import { sprawdzDroge, type Obraz } from '../../silnik/testy/sprawdz-droge.ts';
import type { Uklad } from '../src/index.ts';

const PO_RYSACH = String.raw`M_{rys}`;

function zmianaPoRysach(u: Uklad): Obraz | null {
  const rygiel = rygielRamy(u, 'DE');
  const wynik = rygiel.policz(rygiel.poczatek);
  const krok = wynik.ok ? sladObliczen(wynik, 'sgu-ugiecie-1').find((k) => k.symbol === PO_RYSACH) : undefined;
  const zmiana = (zrodlaKroku(krok ?? {}) ?? []).find((z) => z instanceof Liczba && z.krok === null);

  return krok && zmiana instanceof Liczba ? { liczby: new Map([['zmiana', zmiana]]), miejsce: krok.wzor } : null;
}

describe('moment rygla po zarysowaniu ramy', () => {
  it('zmiana momentu prowadzi do wszystkiego, co ją zmienia: węzłów, przekrojów, betonu i obciążeń, 5.4(3)', () => {
    const { par, zapomniane, urwane } = sprawdzDroge(zbudujZaczatek('pietra'), zmianaPoRysach);

    expect({ zapomniane, urwane }).toEqual({ zapomniane: [], urwane: [] });
    expect(par).toBeGreaterThan(30);
  });

  it('moment po zarysowaniu i moment sprężysty dochodzą do danych ramy', () => {
    const rygiel = rygielRamy(zbudujZaczatek('projekt'), 'DE');
    const wynik = rygiel.policz(rygiel.poczatek);

    if (!wynik.ok) throw new Error('Tego rygla nie da się policzyć.');
    const kroki = sladObliczen(wynik, 'sgu-ugiecie-1').filter((k) => ['M', 'M_z', 'N', PO_RYSACH].includes(k.symbol));

    expect(kroki.map((k) => k.symbol)).toEqual(['M', 'M_z', 'N', PO_RYSACH]);
    expect(kroki.flatMap((k) => (droga(Liczba.zKroku(k)).urwana.length > 0 ? [k.symbol] : []))).toEqual([]);
  });
});
