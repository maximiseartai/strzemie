import { describe, expect, it } from 'vitest';
import {
  krokiPrzechylu, krokiSlupaUkladu, maBeton, policzSlupUkladu, policzUklad, przechylRamy, slupZSilami, zbudujGotowy, zUklad, type ElementSlup, type Material, type SlupUkladu, type Uklad,
} from '../src/index.ts';

const RAMA = zbudujGotowy('ramaWielopietrowa', { przesla: 2, pietra: 2 });

const STAL: Material = { id: 'stal', rodzaj: 'wlasny', nazwa: 'Stal', E: 210_000 };

const IPE_300 = { id: 'IPE 300', rodzaj: 'wlasny', A: 53.8, I: 8360 } as const;

const naRyglach = (u: Uklad, material: Material, ktore: (id: string) => boolean = () => true): Uklad => ({
  ...u, materialy: [...u.materialy, material], przekroje: [...u.przekroje, IPE_300],
  prety: u.prety.map((p) => (p.przekroj === 'rygiel' && ktore(p.id) ? { ...p, material: material.id, przekroj: IPE_300.id } : p)),
});

const element = (slupZSilami({ przekroj: { ksztalt: 'prostokat', b: 300, h: 400 }, wysokosc: 4, l0: 4, sily: [{ nazwa: 'a', N: 1, M: [0, 0] }] }).elementy as ElementSlup[])[0]!;

function slup(u: Uklad, zmiany: Partial<ElementSlup> = {}): SlupUkladu {
  const { zestawy: _, wyboczenie: __, ...reszta } = element;
  const s = policzSlupUkladu(zUklad.parse({ ...u, elementy: [{ ...reszta, id: 'S', prety: ['Słup A1'], ...zmiany }] }), 'S');

  if (!s.ok) throw new Error(s.uwagi[0]!.tresc);

  return s;
}

const wezelGorny = (s: SlupUkladu) => s.dlugosci.pion.wezly!.konce[1];

function sztywnoscWzgledemEIprzezL(s: SlupUkladu): number {
  const { model } = s.rama;
  const [trzyma] = wezelGorny(s).trzymaja;
  const rygiel = model.prety[model.numerPreta.get(trzyma!.id)!]!;

  return (trzyma!.sztywnosc * rygiel.L) / (rygiel.cechy.E * rygiel.cechy.I);
}

const zdanieOWezle = (s: SlupUkladu): string => krokiSlupaUkladu(s).flatMap((r) => r.czesci.flatMap((c) => c.kroki)).find((k) => k.symbol === 'k_2')!.opis;

describe('rygiel, który trzyma słup', () => {
  it('stalowy nie pęka, więc trzyma sztywnością między 3EI/l a 4EI/l, a żelbetowy połową', () => {
    const [zelbet, stal] = [sztywnoscWzgledemEIprzezL(slup(RAMA)), sztywnoscWzgledemEIprzezL(slup(naRyglach(RAMA, STAL)))];
    expect(zelbet).toBeGreaterThan(1.5);
    expect(zelbet).toBeLessThan(2);
    expect(stal).toBeGreaterThan(3);
    expect(stal).toBeLessThan(4);
  });

  it('siła krytyczna ramy ze stalowymi ryglami jest taka jak bez osłabiania, także gdy ktoś zmienił ułamek dla żelbetu', () => {
    const stalowa = naRyglach(RAMA, STAL);
    const [sama, zmieniona] = [slup(stalowa), slup(stalowa, { sztywnoscRygli: 0.3 })].map((s) => s.dlugosci.pion.silaKrytyczna!.mnoznik);
    expect(sama).toBe(zmieniona);
    expect(sama).toBe(slup(stalowa, { sztywnoscRygli: 1 }).dlugosci.pion.silaKrytyczna!.mnoznik);
  });

  it('krok mówi prawdę o każdym ryglu', () => {
    expect(zdanieOWezle(slup(RAMA))).toContain('Rygle mają 50% sztywności, bo są zarysowane.');
    expect(zdanieOWezle(slup(naRyglach(RAMA, STAL)))).toContain('Rygle nie są z betonu, więc nie pękają i mają pełną sztywność.');
    expect(zdanieOWezle(slup(naRyglach(RAMA, STAL)))).not.toMatch(/zarysowan|50%/);
  });

  it('gdy przy słupie są oba rodzaje, każdy ma swoją sztywność', () => {
    const mieszana = naRyglach(RAMA, STAL, (id) => id.startsWith('Rygiel AB'));
    const { zestawy: _, wyboczenie: __, ...reszta } = element;
    const s = policzSlupUkladu(zUklad.parse({ ...mieszana, elementy: [{ ...reszta, id: 'S', prety: ['Słup B1'] }] }), 'S');

    if (!s.ok) throw new Error(s.uwagi[0]!.tresc);
    expect(wezelGorny(s).trzymaja.map((q) => [q.id, q.pekanie])).toEqual([['Rygiel AB1', 'niePeka'], ['Rygiel BC1', 'peka']]);
    expect(zdanieOWezle(s)).toContain('Rygiel BC1 ma 50% sztywności, bo jest zarysowany.');
    expect(zdanieOWezle(s)).toContain('Rygiel AB1 nie jest z betonu, więc nie pęka i ma pełną sztywność.');
  });

  it('gdy z samych liczb nie widać, czy to beton, zostaje połowa i zdanie dlaczego', () => {
    const s = slup(naRyglach(RAMA, { id: 'x', rodzaj: 'wlasny', nazwa: 'Beton lekki', E: 24_000 }));
    expect(sztywnoscWzgledemEIprzezL(s)).toBeLessThan(2);
    expect(zdanieOWezle(s)).toContain('50% sztywności, bo z samych liczb nie widać, czy to beton, który pęka.');
  });
});

const kroki = (u: Uklad, sposob: 'norma' | 'zajecia') => {
  const wynik = policzUklad(u);

  if (!wynik.ok) throw new Error(wynik.uwagi[0]!.tresc);

  return krokiPrzechylu(wynik, przechylRamy(wynik.model, sposob)!, wynik.stany.map(() => 1)).kroki;
};

const stalowa = (u: Uklad): Uklad => ({ ...u, materialy: [STAL], prety: u.prety.map((p) => ({ ...p, material: STAL.id })) });

describe('przechył', () => {
  it('w ramie bez betonu ma te same liczby, ale nie powołuje się na normę żelbetu', () => {
    for (const sposob of ['norma', 'zajecia'] as const) {
      const [zelbet, stal] = [kroki(RAMA, sposob), kroki(stalowa(RAMA), sposob)];
      expect(stal[0]!.wynik).toBe(zelbet[0]!.wynik);
      expect(zelbet.map((k) => k.punkt)).toEqual(['5.2(5) (5.1)', ...zelbet.slice(1).map(() => '5.2(8) (5.4)')]);
      expect(stal.every((k) => k.punkt === '')).toBe(true);
      expect(stal.map((k) => k.opis).join(' ')).not.toContain('Norma');
    }
  });

  it('beton rozpoznaje po prętach, a nie po liście materiałów', () => {
    expect(maBeton(RAMA)).toBe(true);
    expect(maBeton({ ...stalowa(RAMA), materialy: [...RAMA.materialy, STAL] })).toBe(false);
  });
});
