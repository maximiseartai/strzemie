import { describe, expect, it } from 'vitest';
import {
  analizuj, KSZTALTY, porownajPrzekroje, projektStartowy, przekrojW, zbudujModel, zPrzekrojem, type Projekt,
} from '@strzemie/silnik';
import { masaStali, policz, roznica, WIERSZE, wniosek, zapisRoznicy, type Liczby } from '../src/porownanie/liczby.ts';
import { paraKsztaltow, paraZmian } from '../src/porownanie/stan.ts';
import { najmocniejObciazone, STAN, teSameSily } from '../src/porownanie/wykresy.ts';

const start = projektStartowy();
const ok = (p: Projekt) => {
  const w = analizuj(p);
  if (!w.ok) throw new Error('belki nie da się policzyć');
  return w;
};

describe('liczby porównania', () => {
  it.each(KSZTALTY.filter((id) => id !== 'prostokat'))('%s: te same co z silnika, razem z różnicą w procentach', (id) => {
    const para = paraKsztaltow(start, id);
    const [, silnik] = porownajPrzekroje(start, [start.przekroj, para.b.projekt.przekroj]);
    const [a, b] = [policz(para.a.projekt).liczby!, policz(para.b.projekt).liczby!];
    expect(b).toMatchObject(silnik!.liczby!);
    for (const klucz of ['MRd', 'VRd', 'TRd', 'ugiecie'] as const) expect(roznica(a[klucz], b[klucz])).toBeCloseTo(silnik!.roznica![klucz], 9);
  });
  it('dowolna zmiana belki: każda strona ma liczby własnej analizy', () => {
    const po: Projekt = { ...start, zbrojenie: { ...start.zbrojenie, prety: start.zbrojenie.prety.map((g) => (g.id === 'dol-1' ? { ...g, liczba: 6 } : g)) } };
    const { a, b } = paraZmian(start, po);
    const { model, analiza } = ok(po);
    const i = analiza.sgn.Mmax.indexOf(Math.max(...analiza.sgn.Mmax));
    expect(policz(b.projekt).liczby!.MRd).toBe(analiza.nosnosci.MRdDol[i]);
    expect(policz(b.projekt).liczby!.ugiecie).toBe(Math.max(...analiza.stany.quasiStala.ugiecie));
    expect(policz(a.projekt).liczby!.MRd).toBeLessThan(policz(b.projekt).liczby!.MRd);
    expect(model.projekt).toEqual(po);
  });
  it('wykresy σ i τ pokazują te same wartości największe co liczby silnika', () => {
    for (const id of ['dwuteowy', 'skrzynkowy'] as const) {
      const { projekt } = paraKsztaltow(start, id).b;
      const w = ok(projekt);
      const { zginanie, scinanie } = najmocniejObciazone(w);
      const { liczby } = policz(projekt);
      expect(scinanie.tau.najwieksze.tau).toBe(liczby!.tau);
      expect(Math.max(...zginanie.beton.map((p) => -p.sigma))).toBe(liczby!.sigmaBetonu);
      expect(zginanie).toEqual(przekrojW(w, STAN, zginanie.x));
    }
  });
  it('masa stali prostokąta zgadza się z rachunkiem ręcznym', () => {
    // Pręty: (4 · 314,16 + 2 · 113,10) mm² · 6 m · 7850 kg/m³ = 69,84 kg.
    // Strzemię: 2 · (242 + 442) + 20 · 8 = 1528 mm, sztuk 10 + 10 + 10, 50,27 mm² · 1,528 m · 7850 = 0,603 kg.
    expect(masaStali(zbudujModel(start))).toBeCloseTo(69.84 + 30 * 0.603, 1);
  });
});

describe('siły w obu belkach', () => {
  it('przy tej samej ilości betonu są te same, a po zmianie obciążenia już nie', () => {
    const a = ok(start);
    const b = ok(paraKsztaltow(start, 'dwuteowy').b.projekt);
    expect((['M', 'V'] as const).map((s) => teSameSily(a, b, s))).toEqual([true, true]);
    const ciezszy = ok({ ...start, obciazenia: start.obciazenia.map((o) => (o.rodzaj === 'sila' ? { ...o, P: 60 } : o)) });
    expect((['M', 'V'] as const).map((s) => teSameSily(a, ciezszy, s))).toEqual([false, false]);
    expect(teSameSily(a, ok({ ...start, belka: { ...start.belka, dlugosc: 7 } }), 'M')).toBe(false);
  });
  it('kątowy z półką z drugiej strony ma te same pręty i te same liczby', () => {
    const { projekt } = paraKsztaltow(start, 'katowy').b;
    const lustro = zPrzekrojem(projekt, { ...projekt.przekroj, strona: 'lewa' } as Projekt['przekroj']);
    expect(policz(lustro).liczby!.MRd).toBeCloseTo(policz(projekt).liczby!.MRd, 6);
  });
});

describe('wniosek', () => {
  const baza = policz(start).liczby!;
  const z = (zmiany: Partial<Liczby>): Liczby => ({ ...baza, ...zmiany });
  const zdanie = (b: Liczby, skrecana = false, a = baza) => wniosek(a, b, 'Obecna belka', 'Dwuteowy', skrecana);
  it('łączy największą zaletę z największą wadą', () => {
    expect(zdanie(z({ ugiecie: baza.ugiecie * 0.8, MRd: baza.MRd * 1.05, stal: baza.stal * 1.5 }))).toBe('Dwuteowy ugnie się wyraźnie mniej, ale zużyje dużo więcej stali.');
    expect(zdanie(z({ ugiecie: baza.ugiecie * 0.8, MRd: baza.MRd * 1.05 }))).toBe('Dwuteowy ugnie się wyraźnie mniej i przeniesie trochę większy moment.');
    expect(zdanie(z({ MRd: baza.MRd * 1.01 }))).toBe('Dwuteowy zachowa się prawie tak samo.');
  });
  it('o skręcaniu mówi tylko wtedy, gdy coś belkę skręca', () => {
    const b = z({ TRd: baza.TRd * 0.4 });
    expect(zdanie(b)).toBe('Dwuteowy zachowa się prawie tak samo.');
    expect(zdanie(b, true)).toBe('Dwuteowy wytrzyma ponad dwa razy mniejsze skręcanie.');
  });
  it('najpierw mówi, czy belka w ogóle wytrzyma', () => {
    expect(zdanie(z({ wytezenie: 1.2, ugiecie: 1 }))).toBe('Dwuteowy nie wytrzyma tego obciążenia, a obecna belka tak.');
    expect(zdanie(baza, false, z({ wytezenie: 1.2 }))).toBe('Dwuteowy wytrzyma to obciążenie, a obecna belka nie.');
    expect(zdanie(z({ wytezenie: 1.1 }), false, z({ wytezenie: 1.2 }))).toMatch(/Żadna z tych belek nie wytrzyma obciążenia\.$/);
  });
  it('różnicę zapisuje ze znakiem, a brak liczby kreską', () => {
    expect([12.4, -35.6, 0.2, null].map(zapisRoznicy)).toEqual(['+12%', '\u221236%', 'tyle samo', '–']);
    expect([roznica(0, 5), roznica(0, 0), roznica(10, 15)]).toEqual([null, 0, 50]);
    expect(WIERSZE.map((w) => w.klucz)).toEqual(['MRd', 'VRd', 'TRd', 'ugiecie', 'beton', 'stal']);
  });
});
