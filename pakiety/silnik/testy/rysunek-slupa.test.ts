import { describe, expect, it } from 'vitest';
import { arkuszDxf, KLASY_BETONU, rysunekSlupa, wykazSlupa, zestawienieStali, type DaneSlupa, type OtoczenieSlupa } from '../src/index.ts';
import { losowe } from './pomoc.ts';
import { elementyRysunku, masaPodpisow, podpisyPretow } from './rysunek-pomoc.ts';
import { boki, slup, zbrojenie } from './slup-pomoc.ts';

const SREDNICE = [12, 14, 16, 20, 25, 32] as const;

const SAM: OtoczenieSlupa = { nazwa: 'Słup', dol: null, gora: null, wyzej: false };

interface LosowySlup {
  readonly dane: DaneSlupa;
  readonly o: OtoczenieSlupa;
}

function losowy(ziarno: number): LosowySlup {
  const { los } = losowe(ziarno);
  const calkowita = (a: number, b: number): number => a + Math.floor(los() * (b - a + 1));
  const srednica = SREDNICE[calkowita(0, 5)]!;
  const kolo = ziarno % 4 === 0;
  const prety = zbrojenie(kolo ? { uklad: 'okrag', liczba: calkowita(5, 12), srednica } : boki(calkowita(2, 5), srednica, calkowita(0, 2), ziarno % 3 === 0 ? 2 : undefined), 35);
  const rozstaw = 10 * calkowita(12, 40);
  const rygiel = (): OtoczenieSlupa['gora'] => (los() < 0.3 ? null : { h: 50 * calkowita(6, 14), lewy: los() < 0.7, prawy: los() < 0.7 });

  return {
    dane: slup({
      przekroj: kolo ? { ksztalt: 'kolo', srednica: 50 * calkowita(6, 14) } : { ksztalt: 'prostokat', b: 50 * calkowita(6, 12), h: 50 * calkowita(6, 14) },
      prety: { ...prety, strzemiona: { ...prety.strzemiona, rozstaw, rozstawPrzyKoncach: 10 * Math.max(5, Math.floor(0.06 * rozstaw)), spinki: los() < 0.7 } }, beton: KLASY_BETONU[calkowita(2, 9)]!, l: 2.5 + 0.05 * calkowita(0, 100), zestawy: [],
    }),
    o: { nazwa: 'Słup', dol: rygiel(), gora: rygiel(), wyzej: los() < 0.5 },
  };
}

const SLUPY = Array.from({ length: 80 }, (_, i) => ({ ziarno: i + 1, ...losowy(i + 1) }));

const PRZYCZEPNOSC = { srednic: 15, mm: 200, alfa6: 1.5 } as const;

interface ZakotwienieZNormy {
  readonly lb: number;
  readonly l0: number;
}

function zakotwienieZNormy({ beton, stal, parametry: { gammaC, gammaS } }: DaneSlupa, srednica: number): ZakotwienieZNormy {
  const fbd = (2.25 * Math.min(beton.fctk005, 3.1)) / gammaC;
  const lb = (srednica / 4) * (stal.fyk / gammaS / fbd);

  return { lb, l0: Math.max(PRZYCZEPNOSC.alfa6 * lb, PRZYCZEPNOSC.srednic * srednica, PRZYCZEPNOSC.mm) };
}

describe('słup policzony ręcznie: C25/30, B500B, 350 × 350, 4⌀16, 4,00 m w osiach i podciąg 650', () => {
  const dane = slup({ przekroj: { ksztalt: 'prostokat', b: 350, h: 350 }, prety: { ...zbrojenie(boki(2, 16), 30), strzemiona: { srednica: 8, rozstaw: 320, rozstawPrzyKoncach: 190, spinki: false } }, beton: 'C25/30', l: 4, zestawy: [] });
  const w = wykazSlupa(dane, { ...SAM, gora: { h: 650, lewy: true, prawy: true } });

  it('zakład 910 mm: 1,5 · 16/4 · 434,8/2,893, w górę do centymetra', () => { expect(w.zaklad).toBe(910); });

  it('pręt 4 290 + 130 mm ma po zgięciu 4 390 mm, a strzemię 290 × 290 z hakami 1 260 mm', () => {
    expect(w.spis.pozycje.map((p) => [p.rodzaj, p.ksztalt.odcinki, p.dlugosc, p.liczba])).toEqual([['pret', [4290, 130], 4390, 4], ['strzemie', [290, 290, 290, 290], 1260, 16]]);
  });

  it('wykaz waży 27,7 + 8,0 = 35,7 kg', () => {
    const { kolumny, masa } = zestawienieStali(w.spis);

    expect([kolumny.map((k) => k.masa), masa]).toEqual([[8, 27.7], 35.7]);
  });
});

describe('losowy słup', () => {
  it.each(SLUPY)('$ziarno: podpisy na rysunku ważą tyle, co wykaz', ({ dane, o }) => {
    expect(masaPodpisow(podpisyPretow(elementyRysunku(rysunekSlupa(dane, o))))).toBeCloseTo(wykazSlupa(dane, o).spis.masa, 6);
  });

  it.each(SLUPY)('$ziarno: strzemion jest tyle, co w wykazie, stoją dość gęsto, a przy końcach i na zakładzie gęściej', ({ dane, o }) => {
    const { strzemiona, spis, poziomy: { dol, spod }, zaklad } = wykazSlupa(dane, o);
    const [widok] = rysunekSlupa(dane, o).narysuj({ widok: 50, przekroj: 25 });
    const { zbrojenie: { strzemiona: s }, przekroj: p } = dane;
    const bok = p.ksztalt === 'kolo' ? p.srednica : Math.max(p.b, p.h);
    const najgrubszy = Math.max(...wykazSlupa(dane, o).prety.map((q) => q.pret.srednica));
    const gestoDo = dol + Math.max(bok, najgrubszy > 14 ? zaklad : 0);

    expect(widok!.elementy.filter((e) => e.typ === 'linia' && e.warstwa === 'STRZEMIONA')).toHaveLength(spis.pozycje.find((q) => q.rodzaj === 'strzemie')!.liczba);
    expect([strzemiona[0]! - dol, spod - strzemiona.at(-1)!].every((v) => Math.abs(v - 50) <= 1)).toBe(true);

    for (const [i, y] of strzemiona.slice(1).entries()) {
      const geste = strzemiona[i]! < gestoDo - 1 || y > spod - bok + 1;
      expect(y - strzemiona[i]!, `między ${strzemiona[i]} a ${y}`).toBeLessThanOrEqual((geste ? s.rozstawPrzyKoncach : s.rozstaw) + 1);
    }
  });

  it.each(SLUPY)('$ziarno: pręt sięga na zakład nad rygiel albo kotwi się w nim, licząc wprost z 8.4 i 8.7', ({ dane, o }) => {
    const { prety, poziomy: { spod, gora } } = wykazSlupa(dane, o);

    for (const { pret, do: dokad, ramie } of prety) {
      const { lb, l0 } = zakotwienieZNormy(dane, pret.srednica);

      if (o.wyzej) expect(dokad - gora).toBeGreaterThanOrEqual(l0 - 10);
      else if (o.gora) expect(dokad - spod + ramie).toBeGreaterThanOrEqual(lb);
      else expect(ramie).toBeGreaterThan(5 * pret.srednica);

      expect(dokad).toBeLessThanOrEqual(o.wyzej ? Number.POSITIVE_INFINITY : gora - dane.zbrojenie.otulina);
    }
  });

  it('DXF ma wszystkie pozycje i sumę masy', () => {
    for (const { dane, o } of SLUPY.slice(0, 8)) {
      const dxf = arkuszDxf(rysunekSlupa(dane, o));
      const { masa } = zestawienieStali(wykazSlupa(dane, o).spis);

      expect(dxf).toContain(masa.toFixed(1).replace('.', ','));
      expect(dxf).toContain('Wykaz stali');
    }
  });
});
