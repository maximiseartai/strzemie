import { describe, expect, it } from 'vitest';
import { analizuj, type ElementRysunku } from '../src/index.ts';
import { potracenie90 } from '../src/wykaz/ksztalt.ts';
import { wykazStali, type Wykaz } from '../src/wykaz/pozycje.ts';
import { kreskiBelki } from '../src/wykaz/rysunek.ts';
import { zestawienieStali } from '../src/wykaz/spis.ts';
import { losowyProjekt } from './losowy-projekt.ts';

const kgNaMetr = (srednica: number): number => (Math.PI * srednica ** 2 * 7850) / 4e6;

interface Podpisany {
  readonly nr: number;
  readonly sztuk: number;
  readonly srednica: number;
  readonly dlugosc: number;
  readonly kreska: Extract<ElementRysunku, { typ: 'lamana' }>;
}

const WZOR_PODPISU = /^(\d+) {2}(\d+)ø([\d,]+) {2}L=(\d+)$/;

function podpisane(elementy: readonly ElementRysunku[]): Podpisany[] {
  let kreska: Podpisany['kreska'] | null = null;

  return elementy.flatMap((e): Podpisany[] => {
    if (e.typ === 'lamana') kreska = e;
    const m = e.typ === 'tekst' ? WZOR_PODPISU.exec(e.tresc) : null;

    return m && kreska ? [{ nr: Number(m[1]), sztuk: Number(m[2]), srednica: Number(m[3]!.replace(',', '.')), dlugosc: Number(m[4]), kreska }] : [];
  });
}

const dlugoscKreski = ({ punkty }: Podpisany['kreska']): number => punkty.slice(1).reduce((s, [x, y], i) => s + Math.hypot(x - punkty[i]![0], y - punkty[i]![1]), 0);

const ZIARNA = Array.from({ length: 160 }, (_, i) => i + 1);

interface ZbadanaBelka {
  readonly ziarno: number;
  readonly wykaz: Wykaz;
  readonly rysunek: readonly ElementRysunku[];
}

const BELKI = ZIARNA.flatMap((ziarno): ZbadanaBelka[] => {
  const projekt = losowyProjekt(ziarno, false);
  const wynik = analizuj(projekt);
  const wykaz = wykazStali(projekt, wynik);

  return wynik.ok && wykaz.pozycje.length > 0 ? [{ ziarno, wykaz, rysunek: kreskiBelki(projekt, wynik) }] : [];
});

describe('masa z rysunku i z wykazu losowej belki', () => {
  it('jest z czego losować', () => {
    expect(BELKI.length).toBeGreaterThan(60);
    expect(BELKI.filter(({ wykaz }) => wykaz.pozycje.some((p) => p.rodzaj === 'pret' && p.ksztalt.odcinki.length > 1)).length).toBeGreaterThan(5);
  });

  it.each(BELKI)('belka $ziarno: podpisy na rysunku ważą tyle, co wykaz, a narysowany pręt ma podpisaną długość', ({ wykaz, rysunek }) => {
    const prety = podpisane(rysunek);

    expect(prety.reduce((s, p) => s + (p.sztuk * p.dlugosc * kgNaMetr(p.srednica)) / 1000, 0)).toBeCloseTo(wykaz.masa, 6);

    for (const p of prety) {
      const { ksztalt, rodzaj } = wykaz.pozycje[p.nr - 1]!;
      const zewnetrzna = ksztalt.odcinki.reduce((s, o) => s + o, 0);
      const haki = (ksztalt.haki.poczatek?.prosty ?? 0) + (ksztalt.haki.koniec?.prosty ?? 0);

      expect(Math.abs(dlugoscKreski(p.kreska) - zewnetrzna - haki), `pozycja ${p.nr}`).toBeLessThan(rodzaj === 'pret' ? 10 : 1e-6);

      if (rodzaj === 'pret') expect(Math.abs(zewnetrzna - ksztalt.katy.length * potracenie90(p.srednica) - p.dlugosc), `pozycja ${p.nr}`).toBeLessThanOrEqual(5 + 1e-6);
    }
  });

  it.each(BELKI)('belka $ziarno: każda liczba na dole wykazu wynika z liczb nad nią', ({ wykaz }) => {
    const z = zestawienieStali(wykaz);

    for (const [i, k] of z.kolumny.entries()) {
      expect(z.wiersze.reduce((s, w) => s + (w.wKolumnach[i] ?? 0), 0)).toBeCloseTo(k.dlugosc, 6);
      expect(Math.abs(k.dlugosc * k.masaMetra - k.masa)).toBeLessThanOrEqual(0.05 + 1e-9);
    }

    expect(z.kolumny.reduce((s, k) => s + k.masa, 0)).toBeCloseTo(z.masa, 6);
    expect(Math.abs(z.masa - wykaz.masa)).toBeLessThanOrEqual(0.05 * z.kolumny.length + 0.0006 * wykaz.pozycje.reduce((s, p) => s + p.dlugoscRazem, 0));
  });
});
