import { KLIMAT_NA_POCZATEK } from '@strzemie/edycja/klimat';
import { uporzadkuj } from '@strzemie/edycja/uklad';
import { zbudujZaczatek } from '@strzemie/edycja/zaczatki';
import { describe, expect, it } from 'vitest';
import { losowaRama } from '../../uklady/testy/losowa-rama.ts';
import { ocen, PYTAN_W_ROZMOWIE, ulozRozmowe, zadajPytania, type Pytanie, type RodzajElementu } from '../src/index.ts';

const RAMA = { ...zbudujZaczatek('projekt'), klimat: KLIMAT_NA_POCZATEK };

const PYTANIA = zadajPytania(RAMA);

const KOLEJNOSC = ['snieg', 'rygiel', 'slup', 'stopa'] as const satisfies readonly RodzajElementu[];

const nazwy = (pytania: readonly Pytanie[]): string[] => pytania.map((p) => p.id);

const zeZmiana = (pytania: readonly Pytanie[]): number => pytania.filter((p) => p.zmiana !== null).length;

function kolejneRozmowy(pytania: readonly Pytanie[], ile: number): Pytanie[][] {
  const rozmowy: Pytanie[][] = [];

  while (rozmowy.length < ile) rozmowy.push(ulozRozmowe(pytania, rozmowy.map(nazwy)));

  return rozmowy;
}

function sprawdzUlozenie(pytania: readonly Pytanie[], rozmowa: readonly Pytanie[]): void {
  const elementy = rozmowa.map((p) => KOLEJNOSC.indexOf(p.element));

  expect(rozmowa.length).toBeLessThanOrEqual(10);
  expect(new Set(nazwy(rozmowa)).size).toBe(rozmowa.length);
  expect(elementy).toEqual(elementy.toSorted((a, b) => a - b));
  expect(zeZmiana(rozmowa)).toBeLessThanOrEqual(rozmowa.length / 2);
  expect(rozmowa.filter((p) => p.cwiczenie === 'cienszePrety').length).toBeLessThanOrEqual(1);

  for (const element of KOLEJNOSC) {
    const jest = pytania.filter((p) => p.element === element).length;

    if (element !== 'snieg') expect(rozmowa.filter((p) => p.element === element).length, element).toBeGreaterThanOrEqual(Math.min(2, jest));
  }
}

describe('jedna rozmowa', () => {
  it('ma od ośmiu do dziesięciu pytań i zaczyna od tych o rozumieniu', () => {
    const [pierwsza] = kolejneRozmowy(PYTANIA, 1);
    const rozumienie = PYTANIA.filter((p) => p.rozumienie);

    expect(pierwsza!.length).toBe(PYTAN_W_ROZMOWIE.zwykle);
    expect(nazwy(pierwsza!)).toEqual(expect.arrayContaining(nazwy(rozumienie)));
    sprawdzUlozenie(PYTANIA, pierwsza!);
  });

  it('jeszcze raz daje inne pytania, a powtarza dopiero wtedy, gdy innych zabrakło', () => {
    const [pierwsza, druga] = kolejneRozmowy(PYTANIA, 2).map(nazwy);

    expect(druga!.length).toBeGreaterThanOrEqual(PYTAN_W_ROZMOWIE.najmniej);
    expect(druga!.filter((id) => pierwsza!.includes(id))).toEqual([]);
  });

  it('po kilku rozmowach każde pytanie padło', () => {
    const zadane = new Set(kolejneRozmowy(PYTANIA, 4).flatMap(nazwy));

    expect(nazwy(PYTANIA).filter((id) => !zadane.has(id))).toEqual([]);
  });

  it.each([1, 2, 5, 8])('w losowej ramie %d każda z pięciu rozmów trzyma się tych samych reguł', (ziarno) => {
    const pytania = zadajPytania(uporzadkuj(losowaRama(ziarno, {})));

    for (const rozmowa of kolejneRozmowy(pytania, 5)) {
      expect(rozmowa.length).toBeGreaterThanOrEqual(Math.min(PYTAN_W_ROZMOWIE.najmniej, pytania.length / 2));
      sprawdzUlozenie(pytania, rozmowa);
    }
  });
});

describe('na styku', () => {
  it('smukłość 38,3 przy granicy 38,0 dostaje zdanie o różnicy, a siła daleko od granicy nie', () => {
    const smuklosc = PYTANIA.find((p) => p.id === 'slup-drugi-rzad')!;
    const strzemiona = PYTANIA.find((p) => p.id === 'rygiel-czy-strzemiona')!;

    expect(ocen(smuklosc, { rodzaj: 'nieWiem' }).naStyku).toMatch(/^To jest na styku: różnica wynosi \d,\d%\.$/);
    expect(ocen(strzemiona, { rodzaj: 'nieWiem' }).naStyku).toBeNull();
  });
});
