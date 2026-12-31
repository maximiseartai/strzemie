import { describe, expect, it } from 'vitest';
import type { Uklad } from '@strzemie/uklady';
import { ruchyWezla, stanUgiec, ugieciePreta } from '../src/uklad/ruchy.ts';
import { obwiednie } from '../src/uklad/obwiednia.ts';
import { jestObliczona, widziany, wynikRamy, type Obliczona } from '../src/uklad/wynik.ts';
import type { Pokaz } from '../src/uklad/stan.ts';
import { zbudujZaczatek } from '@strzemie/edycja/zaczatki';

function obliczona(u: Uklad, co: Pokaz): Obliczona {
  const w = widziany(u, wynikRamy(u), co, co === 'obwiednia' ? obwiednie(u, 'sgn') : null);

  if (!jestObliczona(w)) throw new Error('Rama się nie policzyła.');

  return w;
}

const portal = (): Uklad => zbudujZaczatek('rama');

const wysokosc = (u: Uklad, wezel: string): number => u.wezly.find((q) => q.id === wezel)!.y;

describe('milimetry przy pręcie i węźle ramy', () => {
  it('rygiel ugina się w dół, a oba górne węzły idą w tę samą stronę', () => {
    const u = portal();
    const w = obliczona(u, 'razem');

    const rygiel = u.prety.find((p) => wysokosc(u, p.od) === wysokosc(u, p.do))!;

    expect(ugieciePreta(u, w, rygiel.id)).toEqual({ nazwa: 'Ugięcie bez rys', wartosc: expect.stringMatching(/^\d+,\d\u202fmm w dół$/) });

    const poziomo = [rygiel.od, rygiel.do].map((id) => ruchyWezla(u, w, id).find((q) => /w prawo|w lewo/.test(q.nazwa))?.nazwa);

    expect(poziomo[0]).toBe(poziomo[1]);
  });

  it('utwierdzona podpora nie ma żadnego wiersza', () => {
    const u = portal();
    const utwierdzona = u.wezly.find((q) => q.podpora?.wiezy.wokolZ === 'zablokowany')!;

    expect(ruchyWezla(u, obliczona(u, 'razem'), utwierdzona.id)).toEqual([]);
  });

  it('przy obwiedni sił obliczeniowych ruch jest z kombinacji charakterystycznej, jako zakres', () => {
    const { obciazenia, przypadki, ...reszta } = portal();

    const u: Uklad = {
      ...reszta, obwiednia: {}, przypadki: [...przypadki, { id: 'Q', nazwa: 'Użytkowe', dzialanie: 'A' }], obciazenia: [...obciazenia, ...obciazenia.map((o) => ({ ...o, id: `${o.id}q`, przypadek: 'Q' }))],
    };

    const w = obliczona(u, 'obwiednia');

    expect(stanUgiec(w)).toBe('charakterystyczna');
    expect(ruchyWezla(u, w, u.prety[0]!.do).every((q) => q.wartosc.includes(' do '))).toBe(true);
  });
});
