import { describe, expect, it } from 'vitest';
import { analizuj, PRZYKLADY, type Projekt } from '@strzemie/silnik';
import { csvBelki, type Odmiana } from '@strzemie/edycja/csv-belki';

/** Belka 6 m z siłą 60 kN w środku, bez ciężaru własnego i mimośrodu: M = PL/4 = 90 kNm, V = ±30 kN. */
const zSila: Projekt = {
  ...PRZYKLADY[0]!.projekt,
  ciezarWlasny: false,
  obciazenia: [{ id: 'P', nazwa: 'Siła', dzialanie: 'G', rodzaj: 'sila', x: 3, P: 60, mimosrod: 0 }],
};

function odczytaj(projekt: Projekt, odmiana: Odmiana): Record<string, string>[] {
  const wynik = analizuj(projekt);
  if (!wynik.ok) throw new Error('Belka testowa musi dać się policzyć.');
  const separator = odmiana === 'excel' ? ';' : ',';
  const [naglowki, ...wiersze] = csvBelki(projekt, wynik.analiza, 'teraz', odmiana).replace('\ufeff', '').trimEnd().split('\r\n')
    .map((w) => [...w.matchAll(new RegExp(`("(?:[^"]|"")*"|[^${separator}]*)(?:${separator}|$)`, 'g'))].map((m) => m[1]!.replace(/^"|"$/g, '')));
  return wiersze.map((w) => Object.fromEntries(naglowki!.slice(0, -1).map((n, i) => [n, w[i]!])));
}

describe('CSV z wartościami wzdłuż belki', () => {
  it('w miejscu siły podaje moment PL/4 i obie strony skoku siły poprzecznej', () => {
    const wMiejscuSily = odczytaj(zSila, 'kropka').filter((w) => w['x [m]'] === '3');
    expect(wMiejscuSily.map((w) => [w['miejsce skoku'], w['M jak położone [kNm]'], w['V jak położone [kN]']])).toEqual([['z lewej', '90', '30'], ['z prawej', '90', '-30']]);
  });
  it('wersja dla Excela różni się tylko znakiem BOM, średnikiem i przecinkiem dziesiętnym', () => {
    const [kropka, excel] = [odczytaj(zSila, 'kropka'), odczytaj(zSila, 'excel')];
    expect(excel).toEqual(kropka.map((w) => Object.fromEntries(Object.entries(w).map(([k, v]) => [k, v.replace('.', ',')]))));
    const wynik = analizuj(zSila);
    if (wynik.ok) expect(csvBelki(zSila, wynik.analiza, 'teraz', 'excel').startsWith('\ufeffx [m];')).toBe(true);
  });
  it('poza zasięgiem pręta zostawia puste pole zamiast NaN', () => {
    const krotki: Projekt = { ...zSila, zbrojenie: { ...zSila.zbrojenie, prety: zSila.zbrojenie.prety.map((g, i) => (i === 0 ? { ...g, odX: 1, doX: 5 } : g)) } };
    const wiersze = odczytaj(krotki, 'kropka');
    const kolumna = Object.keys(wiersze[0]!).find((k) => k.startsWith('σ dół'))!;
    expect([wiersze[0]![kolumna], JSON.stringify(wiersze).includes('NaN')]).toEqual(['', false]);
    expect(Number(wiersze.find((w) => w['x [m]'] === '3')![kolumna])).toBeGreaterThan(0);
  });
});
