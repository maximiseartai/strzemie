import { rygielRamy } from '@strzemie/edycja/rygiel';
import { zbudujZaczatek } from '@strzemie/edycja/zaczatki';
import { droga, Liczba, sladObliczen, type Krok } from '@strzemie/silnik';
import { describe, expect, it } from 'vitest';
import { sprawdzDroge } from '../../silnik/testy/sprawdz-droge.ts';
import type { Uklad } from '../src/index.ts';
import { bezSymetrii, obrazRygla } from './droga-rygla.ts';

const PRZYPADKI = [
  ['rama portalowa', zbudujZaczatek('rama'), 'CD'],
  ['rama dwupiętrowa, rygiel dolny', zbudujZaczatek('pietra'), 'DE'],
  ['rama dwupiętrowa, rygiel górny', zbudujZaczatek('pietra'), 'GH'],
  ['rama przestrzenna bez symetrii', bezSymetrii(zbudujZaczatek('rama3d')), 'CD'],
] as const;

function kroki(u: Uklad, id: string): readonly Krok[] {
  const rygiel = rygielRamy(u, id);
  const wynik = rygiel.policz(rygiel.poczatek);

  if (!wynik.ok) throw new Error('Tego rygla nie da się policzyć.');

  return sladObliczen(wynik, 'zginanie');
}

describe('droga zginania rygla przez obliczenia ramy', () => {
  it.each(PRZYPADKI)('%s: zmienia się dokładnie to, co świeci', (_, u, id) => {
    const { par, przerzutow, urwane, zapomniane, naDarmo } = sprawdzDroge(u, obrazRygla(id));

    expect({ zapomniane, naDarmo, urwane }).toEqual({ zapomniane: [], naDarmo: [], urwane: [] });
    expect(par).toBeGreaterThan(400);
    expect(przerzutow).toBeLessThan(10);
  });

  it('każdy krok zginania rygla „Ramy z projektu” dochodzi do danych, a siła do węzłów i obciążeń ramy', () => {
    const slad = kroki(zbudujZaczatek('projekt'), 'DE');
    const [M] = slad;

    if (!M) throw new Error('Rygiel nie ma kroków zginania.');

    expect(slad.flatMap((k) => (droga(Liczba.zKroku(k)).urwana.length > 0 ? [k.symbol] : []))).toEqual([]);
    expect(new Set(droga(Liczba.zKroku(M)).dane.map((d) => d.sciezka[0]))).toEqual(new Set(['belka', 'materialy', 'obciazenia', 'parametry', 'przekroje', 'wezly']));
  });
});
