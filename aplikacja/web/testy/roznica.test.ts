/** Porównanie z innym wynikiem na belkach z galerii: każda daje się zapytać o wszystko, a własny wynik nigdy nie dostaje powodu. */
import { describe, expect, it } from 'vitest';
import { PRZYKLADY, przygotujRachunek, type Projekt } from '@strzemie/silnik';
import { PRZYKLADY_ZE_STUDIOW } from '../src/przyklady/ze-studiow.ts';
import { policz } from '../src/roznica/licz.ts';
import { domyslnePytania, mozliwePytania, odczytajTabele, zWpisu } from '../src/roznica/liczby.ts';
import { policzScene, szerokoscZPlyta, sztywnosc, zebro } from '../src/roznica/podciag.ts';
import { nazwaPytania } from '../src/roznica/slowa.ts';
import { pytanieZ } from '../src/roznica/stan.ts';

const belki: Projekt[] = [...PRZYKLADY, ...PRZYKLADY_ZE_STUDIOW].map((p) => p.projekt);

describe.each(belki.map((p) => [p.nazwa, p] as const))('%s', (_, projekt) => {
  const r = przygotujRachunek(projekt);

  it.skipIf(!r)('własny wynik jest zgodny, a każde pytanie ma nazwę i liczbę', () => {
    const pytania = mozliwePytania(r!);
    expect(pytania.length).toBeGreaterThan(3);
    for (const p of pytania) {
      expect(nazwaPytania(p, r!).trim()).toMatch(/^\p{Lu}.*\S$/u);
      if (p.wielkosc !== 'ugiecie' && p.wielkosc !== 'rysa') expect(r!.licz(p, {}), nazwaPytania(p, r!)).not.toBeNaN();
    }
    const wzor = pytanieZ(domyslnePytania(r!)[0]!);
    const { rozpoznanie, powody } = policz({ projekt, wzor, liczby: domyslnePytania(r!).map((k) => { const p = pytanieZ(k); return { ...p, wartosc: r!.licz(p, {}), dokladnosc: 0.005 }; }) });
    expect(rozpoznanie!.wniosek).toBe('zgodne');
    expect(powody.length).toBeGreaterThan(0);
  });

  it.skipIf(!r)('wykres każdej wielkości ma skończone liczby na tej samej siatce', () => {
    for (const w of ['M', 'V', 'As', 'MRd', 'ugiecie', 'rysa'] as const) for (const z of [{}, { kombinacja: '6.10' as const }, { otulina: 40, nadPodpora: 'lico' as const }]) {
      const k = r!.krzywa(w, z)!;
      for (const t of [k.dol, ...(k.gora ? [k.gora] : [])]) {
        expect(t).toHaveLength(r!.x.length);
        // Kształtu, którego nie wymiaruje się wzorami z zajęć, nie da się narysować jako potrzebne pręty.
        if (w !== 'As') expect(t.every(Number.isFinite), w).toBe(true);
      }
    }
  });
});

it('dokładność bierze się z liczby wpisanych cyfr', () => {
  const p = pytanieZ('M/przeslo/0');
  expect(zWpisu(p, '165')).toMatchObject({ wartosc: 165, dokladnosc: 0.5 });
  expect(zWpisu(p, '165,0')).toMatchObject({ wartosc: 165, dokladnosc: 0.05 });
  expect(zWpisu(p, ' −12.86 ')).toMatchObject({ wartosc: -12.86, dokladnosc: 0.005 });
  expect(zWpisu(p, 'sto')).toBeNull();
});

it('tabela z odwrotnym znakiem i z innej długości belki', () => {
  const r = przygotujRachunek(belki[0]!)!;
  const L = belki[0]!.belka.dlugosc;
  const tekst = (l: number, znak: number) => ['x\tM', ...Array.from({ length: 11 }, (_, i) => (l * i) / 10).map((x) => `${x}\t${znak * 10 * x * (l - x)}`)].join('\n');
  expect(odczytajTabele({ tekst: tekst(L, -1), odwrocM: null, przypadek: null }, r)).toMatchObject({ odwrocM: true, problem: null });
  expect(odczytajTabele({ tekst: tekst(L, 1), odwrocM: null, przypadek: null }, r)).toMatchObject({ odwrocM: false });
  expect(odczytajTabele({ tekst: tekst(L + 1, 1), odwrocM: null, przypadek: null }, r)!.problem).toContain('a belka ma');
});

describe('żebro na podciągu', () => {
  // Bez płyty: research/23, rozdział 7. Z płytą: docs/ROZNICA.md, sztywność z teownika policzona tu osobno.
  it.each([[500, 12, 99, 57, 83], [600, 53, 84, 78, 75], [900, 89, 72, 96, 70], [1500, 100, 68, 102, 68]])('podciąg wysokości %i mm', (h, nad, wPrzesle, nadZPlyta, wPrzesleZPlyta) => {
    const [sam, zPlyta] = [false, true].map((plyta) => policzScene(sztywnosc({ h, plyta })));
    expect([sam!.nadPodciagiem, sam!.wPrzesle, zPlyta!.nadPodciagiem, zPlyta!.wPrzesle].map(Math.round)).toEqual([nad, wPrzesle, nadZPlyta, wPrzesleZPlyta]);
  });

  it('sztywność z płytą to 48·E·I/L³ teownika ze wzoru Steinera', () => {
    const [bw, h, hf] = [300, 500, 100];
    const bf = szerokoscZPlyta(bw);
    expect(bf).toBe(300 + 2 * (0.2 * 2350 + 600));
    const [A1, A2] = [bw * h, (bf - bw) * hf];
    const y = (A1 * h / 2 + A2 * (h - hf / 2)) / (A1 + A2);
    const I = (bw * h ** 3) / 12 + A1 * (h / 2 - y) ** 2 + ((bf - bw) * hf ** 3) / 12 + A2 * (h - hf / 2 - y) ** 2;
    const Ecm = 22000 * 3.8 ** 0.3;
    expect(sztywnosc({ h, plyta: true }) / ((48 * Ecm * 1e3 * I * 1e-12) / 6 ** 3)).toBeCloseTo(1, 6);
  });

  it('żebro z galerii jest poprawnym projektem na trzech podporach', () => expect(przygotujRachunek(zebro(23_000))!.podpory).toHaveLength(3));
});
