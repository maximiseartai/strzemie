import { projektStartowy } from '@strzemie/silnik';
import { stropHali } from '@strzemie/strop';
import { zbudujGotowy } from '@strzemie/uklady';
import { describe, expect, it } from 'vitest';
import { belkaSciana, plyta, prostokat } from '../../powierzchnie/testy/pomoc.ts';
import { wczytajTresc } from '../src/index.ts';

const zPliku = (t: unknown): unknown => JSON.parse(JSON.stringify(t));

describe('wczytywanie dokumentu', () => {
  it.each([
    ['belka, która nie ma pola rodzaj', projektStartowy()],
    ['rama', zbudujGotowy('ramaPortalowa')],
    ['strop', stropHali()],
    ['ściana', belkaSciana()],
    ['płyta', plyta({ obrys: prostokat(6, 6), podpory: [], obciazenia: [] })],
  ])('%s wraca taka sama', (_, t) => {
    expect(wczytajTresc(zPliku(t))).toEqual(t);
  });

  it('nowsza wersja mówi zdaniem, a zepsuta ściana wskazuje, co jest nie tak', () => {
    expect(() => wczytajTresc({ ...belkaSciana(), wersja: 2 })).toThrow('nowszej wersji');
    const bezKrawedzi = belkaSciana();
    bezKrawedzi.podpory[0] = { ...bezKrawedzi.podpory[0]!, krawedz: 'nie ma' };
    expect(() => wczytajTresc(zPliku(bezKrawedzi))).toThrow('której nie ma');
    expect(() => wczytajTresc({ rodzaj: 'coś z przyszłości' })).toThrow();
    expect(() => wczytajTresc(null)).toThrow();
  });
});
