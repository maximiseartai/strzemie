/** Ugięcie od obciążenia do 50 lat: zgodność ze sprawdzeniem na końcu, niezależny rachunek po drodze i badania długotrwałe. */
import { describe, expect, it } from 'vitest';
import przyklady from '../../../research/dane/przyklady-zmeczenie-drgania.json' with { type: 'json' };
import { porownajWCzasie, rozrzut } from '../../../weryfikacja/laboratorium/w-czasie.ts';
import { analizuj, CZASY, nowyProjekt, PRZYKLADY, ugiecieWCzasie, type OpcjeCzasu, type Projekt } from '../src/index.ts';
import { belkaNaPodporach, liniowe, swobodna, wspornik } from './pomoc.ts';

const licz = (p: Projekt, opcje?: OpcjeCzasu) => {
  const w = analizuj(p);
  if (!w.ok) throw new Error('statyka');
  return { ...ugiecieWCzasie(w, opcje)!, sprawdzenia: w.analiza.sprawdzenia };
};
/** Po takim czasie, w dniach, pełzanie i skurcz mają już wartości końcowe. */
const BARDZO_DLUGO = 1e12;

describe('na końcu to samo ugięcie co w sprawdzeniu', () => {
  const belki: [string, Projekt][] = [
    ['swobodna', swobodna(6, [liniowe('g', 'G', 15, 0, 6), liniowe('q', 'A', 10, 0, 6)])],
    ['ze strzałką odwrotną', swobodna(7, [liniowe('g', 'G', 15, 0, 7)], (p) => { p.belka.strzalkaOdwrotna = 10; })],
    ['mocno ściśnięty beton, pełzanie nieliniowe', swobodna(6, [liniowe('g', 'G', 38, 0, 6)])],
    ['obciążona po 5 dniach', swobodna(6, [liniowe('g', 'G', 12, 0, 6)], (p) => { p.srodowisko.wiekObciazenia = 5; })],
    ['wspornik', wspornik(2.5, [liniowe('g', 'G', 15, 0, 2.5)])],
    ['ciągła, magazyn', belkaNaPodporach([0, 6, 12, 18], 18, [liniowe('g', 'G', 8, 0, 18), liniowe('q', 'E', 20, 0, 18)])],
    ['z różnicą temperatur', swobodna(6, [liniowe('g', 'G', 15, 0, 6), { id: 't', nazwa: 't', dzialanie: 'G', rodzaj: 'temperatura', roznica: 15 }])],
    ['zginana w dwóch kierunkach', swobodna(5, [{ ...liniowe('g', 'G', 15, 0, 5), kat: 25 } as Projekt['obciazenia'][number]])],
    ['B5', PRZYKLADY.find((p) => p.id === 'B5')!.projekt],
  ];
  it.each(belki)('%s', (_, p) => {
    const { czesci, sprawdzenia } = licz(p, { czasy: [0, BARDZO_DLUGO] });
    expect(czesci.length).toBe(sprawdzenia.filter((s) => s.id.startsWith('sgu-ugiecie-')).length);
    for (const c of czesci) {
      const s = sprawdzenia.find((q) => q.id === `sgu-ugiecie-${c.numer}`)!;
      expect(c.koncowe).toBe(s.wartosc);
      expect([c.x, c.granica]).toEqual([s.x, s.granica]);
      expect(Math.abs(c.w[1]! - s.wartosc), `część ${c.numer}`).toBeLessThan(1e-3 + 1e-4 * s.wartosc);
    }
  });
});

describe('przebieg', () => {
  it('zgadza się z rachunkiem zrobionym osobno w Pythonie', () => {
    const { czas } = przyklady.przyklady_wlasne.find((q) => q.id === 'WL-6M')!.wynik as unknown as { czas: Record<string, { ugiecie_mm: number }> };
    const p = nowyProjekt();
    // Belka z raportu 12: sam dół 4 fi 20, g = 8 i q = 10 kN/m z ψ2 = 0,3.
    p.zbrojenie.prety = [p.zbrojenie.prety[0]!];
    p.obciazenia = [liniowe('g', 'G', 8, 0, 6), liniowe('q', 'A', 10, 0, 6)];
    const [c] = licz(p, { czasy: [365, 3650, 18_250, BARDZO_DLUGO] }).czesci;
    ['rok', '10 lat', '50 lat', 'nieskonczonosc'].forEach((kiedy, i) => expect(c!.w[i]! / czas[kiedy]!.ugiecie_mm, kiedy).toBeCloseTo(1, 3));
  });

  it('ugięcie tylko rośnie, a jego części dają razem całość', () => {
    const { czasy, czesci: [c], zdanie, zalozenia } = licz(swobodna(6, [liniowe('g', 'G', 15, 0, 6)], (p) => { p.zbrojenie.prety = [p.zbrojenie.prety[0]!]; }));
    expect(czasy).toEqual(CZASY);
    c!.w.forEach((w, i) => {
      if (i > 0) expect(w).toBeGreaterThan(c!.w[i - 1]!);
      expect(c!.odRazu + c!.odPelzania[i]! + c!.odSkurczu[i]!).toBeCloseTo(w, 9);
      expect(c!.od[i]!).toBeLessThan(w);
      expect(c!.do[i]!).toBeGreaterThan(w);
    });
    expect(c!.odPelzania[0]).toBeCloseTo(0, 9);
    // Prawie wszystko dzieje się w pierwszym roku.
    expect(c!.w[czasy.indexOf(365)]! / c!.w.at(-1)!).toBeGreaterThan(0.85);
    expect(zdanie).toMatch(/^Zaraz po obciążeniu belka ugnie się o .* mm, po roku o .*, a po 50 latach o .* mm\. Prawdziwa belka może się wtedy ugiąć od .* do .* mm\.$/);
    expect(zalozenia.join(' ')).not.toMatch(/NaN|undefined|Infinity/);
  });

  it('bez pełzania i skurczu zostaje tylko utrata pomocy betonu między rysami: β z 1 na 0,5 w 30 dni', () => {
    const { czesci: [c] } = licz(swobodna(6, [liniowe('g', 'G', 15, 0, 6)]), { czasy: [0, 30, 1000], phi: () => 0, epsCs: () => 0 });
    expect(c!.w[1]!).toBeGreaterThan(c!.w[0]!);
    expect(c!.w[2]!).toBe(c!.w[1]!);
  });
});

describe('badania długotrwałe, S. Nejadi 2005: 12 elementów, 380 dni', () => {
  it('ze zmierzonymi własnościami betonu metoda myli się na końcu średnio o 1%', () => {
    const wyniki = porownajWCzasie('z pomiarów');
    expect(wyniki).toHaveLength(12);
    const koniec = rozrzut(wyniki, 'na końcu');
    expect(Math.abs(koniec.sredni)).toBeLessThan(0.03);
    expect([koniec.najmniej, koniec.najwiecej].every((v) => Math.abs(v) < 0.2)).toBe(true);
    expect(rozrzut(wyniki, 'potem').wZakresie).toBeGreaterThan(0.95);
  });

  it('w ciemno: na końcu od −11 do +5% i zawsze w zakresie, a zaraz po obciążeniu średnio o połowę za dużo', () => {
    // Te liczby podają założenia, które widzi użytkownik.
    const wyniki = porownajWCzasie('w ciemno');
    const [razu, potem, koniec] = (['od razu', 'potem', 'na końcu'] as const).map((k) => rozrzut(wyniki, k)) as [ReturnType<typeof rozrzut>, ReturnType<typeof rozrzut>, ReturnType<typeof rozrzut>];
    expect([Math.round(100 * koniec.najmniej), Math.round(100 * koniec.najwiecej), koniec.wZakresie]).toEqual([-11, 5, 1]);
    expect(potem.wZakresie).toBeGreaterThan(0.8);
    expect(razu.sredni).toBeGreaterThan(0.4);
    expect(razu.sredni).toBeLessThan(0.55);
  });
});
