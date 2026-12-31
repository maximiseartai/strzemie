import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { KROJE_EKRANU, krojeEkranuWczytane } from '../src/styl/kroje.ts';

const zPliku = (sciezka: string): string => readFileSync(resolve(import.meta.dirname, sciezka), 'utf8');

const TOKENY = zPliku('../src/styl/tokeny.css');

const wartosc = (kroj: string): string => new RegExp(`${kroj}:\\s*([^;]+);`).exec(TOKENY)![1]!;

const maZnak = (plik: string, znak: string): boolean => [...plik.matchAll(/U\+([\dA-F]+)(?:-([\dA-F]+))?/g)]
  .some(([, od = '', bez = od]) => parseInt(od, 16) <= znak.codePointAt(0)! && znak.codePointAt(0)! <= parseInt(bez, 16));

describe('kroje przed pierwszym ekranem', () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  it('na liście jest każdy krój z tokenów', () => {
    expect([...TOKENY.matchAll(/(--kroj[\w-]*):/g)].flatMap(([, nazwa]) => nazwa ?? []).toSorted()).toEqual(KROJE_EKRANU.toSorted());
  });

  it('czeka na wszystkie kroje, a brak jednego nie zatrzymuje programu', async () => {
    const wczytane: string[] = [];
    vi.stubGlobal('getComputedStyle', () => ({ getPropertyValue: wartosc }));
    vi.stubGlobal('document', { fonts: { load: (kroj: string) => {
      wczytane.push(kroj);

      return kroj.includes('Condensed') ? Promise.reject(new Error('brak pliku')) : Promise.resolve([]);
    } } });

    await expect(krojeEkranuWczytane()).resolves.toBeUndefined();
    expect(wczytane).toEqual(KROJE_EKRANU.map((kroj) => `1rem ${wartosc(kroj)}`));
  });

  it('znaki do wczytania sięgają do każdego pliku kroju, którego używa polski ekran', () => {
    const plikiKroju = zPliku('../../../node_modules/@fontsource-variable/sofia-sans-semi-condensed/index.css').split('@font-face').slice(1);

    const potrzebne = plikiKroju.filter((plik) => Array.from('aąłγσφ²₁⁴≤').some((znak) => maZnak(plik, znak)));

    expect(potrzebne).toHaveLength(4);
    expect(potrzebne.every((plik) => Array.from(zPliku('../src/styl/kroje.ts').match(/= '(.+)';/)![1]!).some((znak) => maZnak(plik, znak)))).toBe(true);
  });

  it('program rysuje się dopiero z krojami', () => {
    expect(zPliku('../src/main.tsx')).toMatch(/krojeEkranuWczytane\(\)\.then\(\(\) => \{\s*createRoot\(/);
  });
});
