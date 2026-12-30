/** O ile mogą wzrosnąć wszystkie obciążenia. Wzorcem jest ta sama belka liczona od nowa ze współczynnikami obciążeń razy m. */
import { describe, expect, it } from 'vitest';
import { analizuj, projektStartowy, PRZYKLADY, zapasBelki, type Projekt } from '../src/index.ts';
import { liniowe, policz, swobodna, wspornik } from './pomoc.ts';

const przyklad = (id: string): Projekt => structuredClone(PRZYKLADY.find((p) => p.id === id)!.projekt);
const zapas = (p: Projekt) => {
  const w = analizuj(p);
  if (!w.ok) throw new Error('statyka');
  return { ...zapasBelki(w), szybki: w.analiza.zapas };
};

/** Czy nośność wystarcza, gdy każdy współczynnik obciążenia jest m razy większy. */
const wytrzymuje = (p: Projekt, m: number): boolean => {
  const { gammaGsup, gammaGinf, gammaQ } = p.parametry;
  return policz({ ...p, parametry: { ...p.parametry, gammaGsup: gammaGsup * m, gammaGinf: gammaGinf * m, gammaQ: gammaQ * m } }).analiza.sprawdzenia
    .every((s) => s.grupa !== 'nosnosc' || s.status !== 'przekroczone' || ['granicaBelki', 'smukloscBoczna', 'odrywanie'].includes(s.id));
};
const smukla = () => swobodna(18, [liniowe('g', 'G', 4, 0, 18)], (p) => { p.przekroj = { ksztalt: 'prostokat', b: 180, h: 900 }; p.zbrojenie.strzemiona[0]!.rozstaw = 100; });

describe('dokładny zapas', () => {
  it.each([['B1', przyklad('B1')], ['B2', przyklad('B2')], ['B4', przyklad('B4')], ['B5', przyklad('B5')], ['B7', przyklad('B7')], ['smukła', smukla()]] as const)(
    '%s: przy podanym mnożniku belka wytrzymuje, a przy większym o 1% już nie', (_, p) => {
      const { mnoznik } = zapas(p);
      expect(mnoznik).toBeGreaterThan(1);
      expect(wytrzymuje(p, mnoznik * 0.999)).toBe(true);
      expect(wytrzymuje(p, mnoznik * 1.01)).toBe(false);
    });

  it('smukła belka przechyla się szybciej, niż rośnie obciążenie, więc odwrotność wytężenia dawałaby za dużo', () => {
    const z = zapas(smukla());
    expect(z.przyczyna).toBe('statecznoscBoczna');
    expect(z.mnoznik).toBeLessThan(z.szybki.mnoznik * 0.95);
  });
});

describe('zapas w wyniku analizy', () => {
  it('gdy decyduje zginanie, wystarcza odwrotność wytężenia', () => {
    const z = zapas(projektStartowy());
    expect(z).toMatchObject({ przyczyna: 'zginanie', szybki: { przyczyna: 'zginanie' } });
    expect(z.mnoznik).toBeCloseTo(1 / policz(projektStartowy()).jedno('zginanie').wytezenie, 12);
  });

  it('nie pomija docisku: podpora szerokości 40 mm zgniecie beton przed wyczerpaniem przekroju', () => {
    const p = swobodna(6, [liniowe('g', 'G', 30, 0, 6)], (q) => { q.belka.podpory.forEach((s) => { s.szerokosc = 40; }); });
    const { analiza, jedno } = policz(p);
    expect(analiza.zapas).toEqual({ mnoznik: 1 / jedno('docisk').wytezenie, przyczyna: 'docisk', x: jedno('docisk').x });
    expect(jedno('docisk').wytezenie).toBeGreaterThan(jedno('zginanie').wytezenie);
  });

  it('nie pomija zakotwienia: ze wspornika pręty wysuną się ze ściany', () => {
    const p = wspornik(2, [liniowe('g', 'G', 20, 0, 2)], (q) => { q.belka.podpory[0]!.zakotwienie = 300; });
    expect(policz(p).analiza.zapas).toMatchObject({ przyczyna: 'zakotwienieWUtwierdzeniu', x: 0 });
  });

  it('belka bez obciążenia ma nieskończony zapas', () => {
    expect(zapas(swobodna(6, []))).toMatchObject({ mnoznik: Infinity, przyczyna: '' });
  });
});
