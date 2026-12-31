import { rygielRamy } from '@strzemie/edycja/rygiel';
import { zbudujZaczatek } from '@strzemie/edycja/zaczatki';
import { droga, Liczba, sladObliczen, zrodlaKroku } from '@strzemie/silnik';
import { describe, expect, it } from 'vitest';
import { sprawdzDroge, type Obraz } from '../../silnik/testy/sprawdz-droge.ts';
import type { Uklad } from '../src/index.ts';

const PO_RYSACH = String.raw`M_{rys}`;

function zmianaIUgiecie(u: Uklad): Obraz | null {
  const rygiel = rygielRamy(u, 'DE');
  const wynik = rygiel.policz(rygiel.poczatek);
  const kroki = wynik.ok ? sladObliczen(wynik, 'sgu-ugiecie-1') : [];
  const zRachunku = (symbol: string): readonly Liczba[] => kroki.flatMap((k) => (k.symbol === symbol ? (zrodlaKroku(k) ?? []).flatMap((z) => (z instanceof Liczba && z.pochodzenie.rodzaj === 'rachunek' ? [z] : [])) : []));
  const [zmiana, ugiecie] = [zRachunku(PO_RYSACH)[0], zRachunku('f')[0]];

  return zmiana && ugiecie ? { liczby: new Map([['zmiana', zmiana], ['ugięcie', ugiecie]]), miejsce: kroki.map((k) => k.symbol).join() } : null;
}

describe('moment rygla po zarysowaniu ramy', () => {
  it('zmiana momentu i ugięcie prowadzą do wszystkiego, co je zmienia: węzłów, przekrojów, betonu i obciążeń, 5.4(3), 7.4.3', () => {
    const { par, zapomniane, urwane } = sprawdzDroge(zbudujZaczatek('pietra'), zmianaIUgiecie);

    expect({ zapomniane, urwane }).toEqual({ zapomniane: [], urwane: [] });
    expect(par).toBeGreaterThan(60);
  });

  it('każdy krok ugięcia rygla „Ramy z projektu” dochodzi do danych', () => {
    const rygiel = rygielRamy(zbudujZaczatek('projekt'), 'DE');
    const wynik = rygiel.policz(rygiel.poczatek);

    if (!wynik.ok) throw new Error('Tego rygla nie da się policzyć.');
    const kroki = sladObliczen(wynik, 'sgu-ugiecie-1');

    expect(kroki.map((k) => k.symbol)).toEqual(expect.arrayContaining(['M', 'N', PO_RYSACH, 'E_{c,eff}', String.raw`\kappa_{pion}`, 'f', 'f_{lim}']));
    expect(kroki.filter((k) => zrodlaKroku(k) === null).map((k) => k.symbol)).toEqual([]);
    expect(kroki.flatMap((k) => (droga(Liczba.zKroku(k)).urwana.length > 0 ? [k.symbol] : []))).toEqual([]);
  });
});
