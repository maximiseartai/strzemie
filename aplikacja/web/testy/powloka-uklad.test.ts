/** Szerokości pasków: co wybrał użytkownik, co się mieści i co zostaje z uszkodzonego zapisu. */
import { globSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { NAJWEZSZY_PROGRAM } from '../src/ui/najwezszy-program.ts';
import { najwiecej, odczytaj, zmiesc, znika, type Okno } from '../src/powloka/uklad.ts';

const REM = 16;
const px = (rem: number) => Math.round(rem * REM);
const DOMYSLNE = { lewy: 20, prawy: 22.5, dol: 20 };
const okno = (szerokosc: number, z: Partial<Okno> = {}): Okno => ({ szerokosc, wysokosc: 900, uklad: 'szeroki', lewy: true, prawy: true, ...z });
const mieszcza = (szerokosc: number, wybrane = DOMYSLNE, z: Partial<Okno> = {}) => {
  const { lewy, prawy } = zmiesc(wybrane, okno(szerokosc, z), REM);
  return [px(lewy), px(prawy)];
};

describe('szerokości, które się mieszczą', () => {
  it('przy brakującym miejscu najpierw ustępuje prawy pasek, a belka ma zawsze co najmniej 480 px', () => {
    expect(mieszcza(1440)).toEqual([320, 360]);
    expect(mieszcza(1150)).toEqual([320, 350]);
    expect(mieszcza(1100)).toEqual([300, 320]);
    const szerokie = { lewy: 30, prawy: 35, dol: 20 };
    for (const szerokosc of [1100, 1180, 1300, 1440, 1700]) {
      const [lewy, prawy] = mieszcza(szerokosc, szerokie);
      expect(szerokosc - lewy! - prawy!, `${szerokosc}`).toBeGreaterThanOrEqual(480);
    }
  });
  it('drugi pasek nie zabiera miejsca, gdy jest schowany albo leży pod belką', () => {
    expect(mieszcza(1100, DOMYSLNE, { prawy: false })[0]).toBe(320);
    expect(mieszcza(900, DOMYSLNE, { uklad: 'sredni' })[0]).toBe(320);
    expect(mieszcza(768, DOMYSLNE, { uklad: 'sredni' })[0]).toBe(288);
  });
  it('ciągnięta krawędź zatrzymuje się na drugim pasku, na swoim maksimum albo na 60% okna', () => {
    expect(px(najwiecej('lewy', DOMYSLNE, okno(1440), REM))).toBe(480);
    expect(px(najwiecej('lewy', DOMYSLNE, okno(1200), REM))).toBe(360);
    expect(px(najwiecej('prawy', DOMYSLNE, okno(1700), REM))).toBe(560);
    expect(px(najwiecej('dol', DOMYSLNE, okno(900, { uklad: 'sredni', wysokosc: 1000 }), REM))).toBe(600);
  });
  it('pismo 200% podwaja wszystkie wymiary', () => {
    expect(zmiesc(DOMYSLNE, okno(2880), 32)).toMatchObject({ lewy: 20, prawy: 22.5 });
    expect(zmiesc(DOMYSLNE, okno(2200), 32)).toMatchObject({ lewy: 18.75, prawy: 20 });
  });
  it('pasek znika dopiero poniżej połowy swojego minimum', () => {
    expect([znika('lewy', 141 / REM), znika('lewy', 139 / REM), znika('prawy', 161 / REM), znika('prawy', 159 / REM)]).toEqual([false, true, false, true]);
  });
});

describe('zapamiętany układ', () => {
  it.each<[string, string | null]>([['nic', null], ['urwany tekst', '{"lewy": 2'], ['tablica', '[1,2]'], ['liczba', '7'], ['null', 'null'], ['złe typy', '{"lewy":"20","prawy":null,"dol":{},"lewySchowany":1}'], ['nieskończoność', '{"lewy":1e999}']])('%s daje wartości domyślne', (_, zapis) => {
    expect(odczytaj(zapis)).toEqual({ ...DOMYSLNE, lewySchowany: false });
  });
  it('dobre wartości zostają, a te spoza zakresu trafiają na jego koniec', () => {
    expect(odczytaj('{"lewy":25,"prawy":900,"dol":-3,"lewySchowany":true}')).toEqual({ lewy: 25, prawy: 35, dol: 12.5, lewySchowany: true });
  });
});

describe('progi układu', () => {
  const PROGI = new Set(['47.99em', '61.99em', '68em', '68.74em', '71.99em']);
  const zrodla = resolve(import.meta.dirname, '../src');

  it('strona nie robi się węższa niż najwęższy program, także w powiększeniu', () => {
    const uklad = readFileSync(resolve(zrodla, 'powloka/uklad.module.css'), 'utf8');

    expect(uklad).toMatch(new RegExp(`\\.aplikacja \\{[^}]*min-width: ${NAJWEZSZY_PROGRAM}rem;`, 'u'));
  });

  it('style nie wprowadzają nowego progu szerokości okna', () => {
    const obce = globSync('**/*.css', { cwd: zrodla }).flatMap((plik) => [...readFileSync(resolve(zrodla, plik), 'utf8').matchAll(/@media[^{]*/gu)]
      .flatMap(([zapytanie]) => [...zapytanie.matchAll(/(?:min|max)-width:\s*([\d.]+\w+)/gu)].flatMap(([, prog = '']) => (PROGI.has(prog) ? [] : [`${plik}: ${prog}`]))));

    expect(obce).toEqual([]);
  });
});
