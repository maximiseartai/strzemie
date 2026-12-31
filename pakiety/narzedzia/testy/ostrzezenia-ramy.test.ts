import type { PolaJson } from '@strzemie/edycja/json';
import { pustyUklad } from '@strzemie/edycja/uklad';
import { zUklad, type Uklad } from '@strzemie/uklady';
import { beforeAll, describe, expect, it } from 'vitest';
import { rozmowa } from './pomoc.ts';

const WYSOKOSC = 5;

const NIEPOLICZONE = /część obciążenia leży poza prętem i nie jest liczona/;

const PYTANIA: readonly PolaJson[] = [
  { o: 'statecznosc' }, { o: 'naprezenia' }, { o: 'naprezenia', pret: 'AB' }, { o: 'sily' }, { o: 'reakcje' }, { o: 'mechanika' }, { o: 'tabela', jaka: 'sily' }, { o: 'tabela', jaka: 'reakcje' },
];

let slup: Uklad;

const zDrugaOsiaNa = (x: number): Uklad => ({
  ...slup, obciazenia: slup.obciazenia.map((o) => (o.rodzaj === 'liniowe' ? { id: o.id, przypadek: o.przypadek, rodzaj: 'pojazd', przejazd: false, prety: o.prety, x: 1, osie: [{ dx: 0, P: 5 }, { dx: x - 1, P: 5 }] } : o)),
});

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

describe('obciążenie, którego silnik nie policzył', () => {
  it.each(PYTANIA)('%o: odpowiedź to mówi', async (pytanie) => {
    const { zdania } = await rozmowa(zDrugaOsiaNa(WYSOKOSC + 2)).wolaj('policz', { pytanie });
    expect(zdania?.join(' ')).toMatch(NIEPOLICZONE);
    const calePoliczone = await rozmowa(zDrugaOsiaNa(WYSOKOSC)).wolaj('policz', { pytanie });
    expect(calePoliczone.zdania?.join(' ')).not.toMatch(NIEPOLICZONE);
  });
  it('stan mówi to, zanim agent o cokolwiek zapyta', async () => {
    expect(JSON.stringify(await rozmowa(zDrugaOsiaNa(WYSOKOSC + 2)).wolaj('stan'))).toMatch(NIEPOLICZONE);
  });
});
