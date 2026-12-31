import { projektStartowy } from '@strzemie/silnik';
import { stropHali } from '@strzemie/strop';
import { zbudujGotowy } from '@strzemie/uklady';
import { describe, expect, it } from 'vitest';
import { ZodError } from 'zod';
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
    expect(() => wczytajTresc({ rodzaj: 'coś z przyszłości' })).toThrow('nowszej wersji');
    expect(() => wczytajTresc(null)).toThrow();
  });

  const rama = zbudujGotowy('ramaPortalowa');
  const strop = stropHali();

  it.each([
    ['materiał pręta', { ...rama, materialy: rama.materialy.map((m) => ({ ...m, rodzaj: 'stal', gatunek: 'S235' })) }],
    ['element ramy', { ...rama, elementy: [{ id: 'R', rodzaj: 'element z przyszłości' }] }],
    ['element stropu', { ...strop, elementy: strop.elementy.map((e) => ({ ...e, rodzaj: 'element z przyszłości' })) }],
    ['kształt przekroju', { ...projektStartowy(), przekroj: { ksztalt: 'szesciokat' } }],
  ])('nieznany %s każe zaktualizować program', (_, t) => {
    expect(() => wczytajTresc(zPliku(t))).toThrow('nowszej wersji');
  });

  it('element bez rodzaju jest zepsuty, a nie nowszy', () => {
    expect(() => wczytajTresc(zPliku({ ...rama, elementy: [{ id: 'R' }] }))).toThrow(ZodError);
  });
});
