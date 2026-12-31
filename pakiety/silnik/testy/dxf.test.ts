import { describe, expect, it } from 'vitest';
import { analizujPlyte, arkuszDxf, nowaPlyta, nowyProjekt, rysunekDxf, rysunekPlytyStropu, type RysunekZbrojenia } from '../src/index.ts';
import { zasieg, zapiszDxf } from '../src/wykaz/dxf.ts';
import { linia, napis } from '../src/wykaz/kreski.ts';

type Para = readonly [kod: number, wartosc: string];

function pary(dxf: string): Para[] {
  const wiersze = dxf.split('\r\n');

  return Array.from({ length: Math.floor(wiersze.length / 2) }, (_, i): Para => [Number(wiersze[2 * i]), wiersze[2 * i + 1]!]);
}

const wartosc = (rekord: readonly Para[], kod: number): number => Number(rekord.find(([k]) => k === kod)![1]);

function rekordy(dxf: string, typ: string): Para[][] {
  const wszystkie = pary(dxf);
  const poczatki = wszystkie.flatMap(([kod], i) => (kod === 0 ? [i] : []));

  return poczatki.flatMap((od, i) => (wszystkie[od]![1] === typ ? [wszystkie.slice(od, poczatki[i + 1])] : []));
}

const napisy = (dxf: string): string[] => rekordy(dxf, 'TEXT').map((r) => r.find(([k]) => k === 1)![1]);

const odczytany = (tekst: string): string => tekst.replaceAll('%%%%%%', '\0').replaceAll('%%c', '⌀').replaceAll('\0', '%%').replaceAll(/\\U\+([0-9A-F]{4})/g, (_, kod: string) => String.fromCodePoint(Number.parseInt(kod, 16)));

function plyta(L: number, przesla: number): RysunekZbrojenia {
  const n = nowaPlyta();
  const [pierwsza, druga] = n.belka.podpory;
  const podpory = Array.from({ length: przesla + 1 }, (_, i) => ({ ...(i === 0 ? pierwsza! : druga!), id: `P${i}`, x: (L * i) / przesla }));
  const w = analizujPlyte({ ...n, nazwa: 'Płyta', belka: { ...n.belka, dlugosc: L, podpory }, obciazenia: [{ id: 'q', nazwa: 'Użytkowe', dzialanie: 'B', rodzaj: 'liniowe', x1: 0, x2: L, q1: 3, q2: 3, mimosrod: 0 }], zbrojenie: { ...n.zbrojenie, prety: n.zbrojenie.prety.map((g) => ({ ...g, odX: 0, doX: L })) } });

  if (!w.ok) throw new Error(w.uwagi.map((u) => u.tresc).join(' '));

  return rysunekPlytyStropu(w, L);
}

describe('nazwa z trudnymi znakami', () => {
  it.each([
    ['Żółć „Łącznik”', 'Żółć „Łącznik”'], ['pręt ⌀12 i 50%%c', 'pręt ⌀12 i 50%%c'], ['\\U+0041', '\\U+0041'], ['dwie\nlinie', 'dwie linie'], ['dom 🏠', 'dom ?'],
  ])('%s wraca jako %s, a plik zostaje w ASCII', (nazwa, wraca) => {
    const dxf = rysunekDxf({ ...nowyProjekt(), nazwa });
    expect(odczytany(napisy(dxf)[0]!)).toBe(wraca);
    expect(dxf).toMatch(/^[\x20-\x7e\r\n]*$/);
  });
});

describe('widok po otwarciu', () => {
  it.each([
    ['belka', rysunekDxf(nowyProjekt())], ['płyta', arkuszDxf(plyta(12, 4))], ['jedna długa linia', zapiszDxf([linia('BETON', [0, 0], [9000, 0])], [])],
  ])('%s: okno obejmuje cały rysunek', (_, dxf) => {
    const [okno] = rekordy(dxf, 'VPORT');
    const [srodekX, srodekY, wysokosc] = [12, 22, 40].map((kod) => wartosc(okno!, kod));
    const naglowek = pary(dxf);
    const [min, max] = ['$EXTMIN', '$EXTMAX'].map((nazwa) => naglowek.findIndex(([k, v]) => k === 9 && v === nazwa)).map((i) => [Number(naglowek[i + 1]![1]), Number(naglowek[i + 2]![1])] as const) as [readonly [number, number], readonly [number, number]];
    const szerokosc = wysokosc! * wartosc(okno!, 41);
    expect(srodekX! - szerokosc / 2).toBeLessThanOrEqual(min[0]);
    expect(srodekX! + szerokosc / 2).toBeGreaterThanOrEqual(max[0]);
    expect(srodekY! - wysokosc! / 2).toBeLessThanOrEqual(min[1]);
    expect(srodekY! + wysokosc! / 2).toBeGreaterThanOrEqual(max[1]);
  });
});

describe('napisy na wydruku', () => {
  it.each([[4, 1], [12, 4], [18, 6]] as const)('płyta %i m: 2,5 mm w skali, w której rzut mieści się na A3', (L, przesla) => {
    const r = plyta(L, przesla);
    const dxf = arkuszDxf(r);
    const skala = Number(/wydruk 1:(\d+)/.exec(dxf)![1]);
    const wysokosci = rekordy(dxf, 'TEXT').map((t) => wartosc(t, 40));
    expect(Math.min(...wysokosci)).toBe(2.5 * skala);

    for (const { elementy } of r.narysuj({ widok: 2.5 * skala, przekroj: 2.5 * skala })) {
      const { min, max } = zasieg(elementy);
      expect((max[0] - min[0]) / skala).toBeLessThanOrEqual(390);
      expect((max[1] - min[1]) / skala).toBeLessThanOrEqual(260);
    }
  });

  it.each([[6, 20], [9, 25], [13.5, 50], [24, 100]] as const)('belka %f m: widok ma napisy na 1:%i, w której mieści się na A3, a przekroje zostają przy 1:20', (L, skala) => {
    const p = nowyProjekt();
    const [a, b] = p.belka.podpory;
    const belka = { ...p, belka: { ...p.belka, dlugosc: L, podpory: [a!, { ...b!, x: L }] }, zbrojenie: { ...p.zbrojenie, prety: p.zbrojenie.prety.map((g) => ({ ...g, odX: 0, doX: L })), strzemiona: p.zbrojenie.strzemiona.slice(0, 1).map((s) => ({ ...s, odX: 0, doX: L })) } };
    const teksty = rekordy(rysunekDxf(belka), 'TEXT');
    const wysokosc = (tresc: RegExp): number => wartosc(teksty.find((t) => tresc.test(t.find(([k]) => k === 1)![1]))!, 40);
    expect((L * 1000 + 250) / skala).toBeLessThanOrEqual(390);
    expect([wysokosc(/ {2}\d+%%c\d+ {2}L=\d{4}/), wysokosc(/^\d+ nr\d+ co/), wysokosc(/^\d+: \d+%%c/)]).toEqual([2.5 * skala, 2.5 * skala, 50]);
  });

  it('napis pochylony i wyrównany wraca z tym samym kątem i punktem', () => {
    const [t] = rekordy(zapiszDxf([napis('OPISY', [100, 50], 'zakład', 50, { wyrownanie: 'srodek', kat: 90 })], []), 'TEXT');
    expect([50, 72, 11, 21].map((kod) => wartosc(t!, kod))).toEqual([90, 1, 100, 50]);
  });
});
