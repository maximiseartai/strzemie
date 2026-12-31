import type { PolaJson } from '@strzemie/edycja/json';
import { pustyUklad } from '@strzemie/edycja/uklad';
import { zUklad, type Uklad } from '@strzemie/uklady';
import { beforeAll, describe, expect, it } from 'vitest';
import { rozmowa } from './pomoc.ts';

const WYSOKOSC = 5;

const NIEPOLICZONE = /węzła nic nie trzyma, więc wymuszony ruch niczego nie zmienia/;

const PYTANIA: readonly PolaJson[] = [
  { o: 'statecznosc' }, { o: 'naprezenia' }, { o: 'naprezenia', pret: 'AB' }, { o: 'sily' }, { o: 'reakcje' }, { o: 'mechanika' }, { o: 'tabela', jaka: 'sily' }, { o: 'tabela', jaka: 'reakcje' },
];

let slup: Uklad;

const zOsiadaniem = (wezel: 'A' | 'B'): Uklad => ({ ...slup, obciazenia: [...slup.obciazenia, { id: 'osiadanie', przypadek: slup.przypadki[0]?.id ?? '', rodzaj: 'osiadanie', wezel, ruch: { y: -5 } }] });

beforeAll(async () => {
  const k = rozmowa(pustyUklad());
  await k.zmien(
    { co: 'dodaj', rodzaj: 'pret', dane: { od: { x: 0, y: 0 }, do: { x: 0, y: WYSOKOSC }, profil: 'HEB 200' } },
    { co: 'dodaj', rodzaj: 'podpora', dane: { wezel: 'A', rodzaj: 'utwierdzenie' } },
    { co: 'dodaj', rodzaj: 'obciazenie', dane: { wezel: 'B', P: 100 } },
    { co: 'dodaj', rodzaj: 'obciazenie', dane: { pret: 'AB', q: 2, kierunek: 'prawo' } },
  );
  slup = zUklad.parse(k.okno.tresc());
});

describe('wymuszony ruch węzła, którego nic nie trzyma', () => {
  it.each(PYTANIA)('%o: odpowiedź to mówi', async (pytanie) => {
    const { zdania } = await rozmowa(zOsiadaniem('B')).wolaj('policz', { pytanie });
    expect(zdania?.join(' ')).toMatch(NIEPOLICZONE);
    const calePoliczone = await rozmowa(zOsiadaniem('A')).wolaj('policz', { pytanie });
    expect(calePoliczone.zdania?.join(' ')).not.toMatch(NIEPOLICZONE);
  });
  it('stan mówi to, zanim agent o cokolwiek zapyta', async () => {
    expect(JSON.stringify(await rozmowa(zOsiadaniem('B')).wolaj('stan'))).toMatch(NIEPOLICZONE);
  });
});
