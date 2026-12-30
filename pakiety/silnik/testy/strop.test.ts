/** Zebranie obciążeń ze stropu: opublikowane przykłady, bilans obciążenia i zgodność danych z research/dane/obciazenia.json. */
import { describe, expect, it } from 'vitest';
import dane from '../../../research/dane/obciazenia.json' with { type: 'json' };
import {
  alfaA, ciezarWarstwy, MATERIALY_WARSTW, nowyProjekt, obciazeniaStropu, OPIS_UZYTKOWANIA, powierzchniaStropu, SCIANKI, STROPY_GESTOZEBROWE,
  UZYTKOWANIA, ZAWARTOSC_STROPU, zbierzStrop, zgodneZeStropem, zProjekt, type Obciazenie, type Projekt, type Strop, type Warstwa,
} from '../src/index.ts';
import { policz } from './pomoc.ts';

const w = (nazwa: string, grubosc: number, ciezar: number): Warstwa => ({ nazwa, grubosc, ciezar });
const naM2 = (nazwa: string, g: number): Warstwa => ({ nazwa, g });
const pasmo = (szerokosc: number) => ({ rodzaj: 'pasmo', szerokosc }) as const;
const krzyzowo = (szerokosc: number, obustronnie = false) => ({ rodzaj: 'krzyzowo', szerokosc, obustronnie }) as const;
const strop = (z: Partial<Strop>): Strop => ({ id: 'strop-1', nazwa: 'Strop', warstwy: [], uzytkowanie: 'B', q: 0, scianki: 0, rozklad: pasmo(1), ...z });

const belka = (dlugosc: number, osie: readonly number[] = [0, dlugosc]): Projekt['belka'] => ({
  dlugosc, podpory: osie.map((x, i) => ({ id: 'ABCDEFGH'[i]!, x, rodzaj: 'przegubowa', blokujeSkrecanie: true, szerokosc: 250, osiadanie: 0 })),
});
const zeStropem = (s: Strop, b: Projekt['belka']): Projekt => ({ ...nowyProjekt(), belka: b, ciezarWlasny: false, obciazenia: obciazeniaStropu(s, b) });
const suma = (o: readonly Obciazenie[]) => o.reduce((r, v) => r + (v.rodzaj === 'liniowe' ? ((v.q1 + v.q2) / 2) * (v.x2 - v.x1) : Number.NaN), 0);

/** Różnica względna wobec wartości wydrukowanej w źródle. Zlecenie wymaga do 1%. */
const zgodne = (wartosc: number, zrodlo: number) => expect(Math.abs(wartosc / zrodlo - 1), `${wartosc} wobec ${zrodlo}`).toBeLessThan(0.01);

describe('opublikowane przykłady', () => {
  it.each([
    {
      // Goodchild i in., Worked Examples to Eurocode 2, tom 1, CCIP-041, 2009, p. 2.12.1. Bez żebra i ściany, bo nie należą do stropu.
      zrodlo: 'Concrete Centre 2.12.1, belka ciągła w budynku mieszkalnym',
      s: strop({ warstwy: [w('slab', 175, 25), w('screed', 50, 22), naM2('finishes', 0.5)], uzytkowanie: 'A-stropy', q: 1.5, rozklad: pasmo(6) }),
      stale: 26.3 + 6.6 + 3.0, zmienne: 9.0,
    },
    {
      // Ta sama książka, p. 3.4.1 i rysunek 3.21: 5 m stropu na belkę skrajną.
      zrodlo: 'Concrete Centre 3.4, belka skrajna',
      s: strop({ warstwy: [w('slab', 300, 25), naM2('finishes', 1)], q: 4, rozklad: pasmo(5) }),
      stale: 42.5, zmienne: 20.0,
    },
    {
      // J. Gajewski, UTP Bydgoszcz, Zaprojektować wybrane elementy stropu stalowego zgodnie z PN-EN, p. 1.3, 1.4 i 2.2.
      zrodlo: 'Gajewski, belka stropowa magazynu',
      s: strop({
        warstwy: [w('płytki', 15, 30), w('wylewka', 30, 21), w('styropian', 30, 0.45), w('płyta', 150, 25), w('tynk', 10, 12)],
        uzytkowanie: 'E1', q: 7.5, scianki: 1.2, rozklad: pasmo(2.5),
      }),
      stale: 12.41, zmienne: 21.75,
    },
    {
      // calctree.com/resources/dead-load-live-load, belki co 4 m, bez ciężaru belki 0,8 kN/m.
      zrodlo: 'CalcTree, belka stropu biurowego',
      s: strop({ warstwy: [w('slab', 200, 25), w('screed', 50, 22), naM2('ceiling', 0.5)], q: 3, rozklad: pasmo(4) }),
      stale: 27.2 - 0.8, zmienne: 12.0,
    },
  ])('$zrodlo', ({ s, stale, zmienne }) => {
    const z = zbierzStrop(s, belka(6));
    zgodne(z.stale, stale);
    zgodne(z.zmienne, zmienne);
  });

  it('CalcTree: αA = 0,81 dla biura i 32 m²', () => {
    expect(powierzchniaStropu(strop({ rozklad: pasmo(4) }), belka(8))).toBeCloseTo(32, 9);
    zgodne(alfaA('B', 32), 0.81);
  });

  // thecivilengineerings.com, płyta 5 × 6 m oparta na czterech bokach, 10 kN/m². Źródło podaje momenty z obciążenia zastępczego nl/2·(1 − 1/3k²) i nl/3.
  it.each([
    { bok: 'dłuższy, trapez', L: 6, poprzek: 5, szczyt: 25, M: 86.454, odcinkow: 3 },
    { bok: 'krótszy, trójkąt', L: 5, poprzek: 6, szczyt: 25, M: 52.084, odcinkow: 2 },
  ])('płyta na czterech bokach, bok $bok', ({ L, poprzek, szczyt, M, odcinkow }) => {
    const s = strop({ warstwy: [naM2('płyta', 10)], rozklad: krzyzowo(poprzek) });
    const p = zeStropem(s, belka(L));
    expect(zbierzStrop(s, p.belka).stale).toBeCloseTo(szczyt, 9);
    expect(p.obciazenia.filter((o) => o.dzialanie === 'G')).toHaveLength(odcinkow);
    zgodne(Math.max(...policz(p).analiza.stany.charakterystyczna.sily.M), M);
  });
});

describe('rozkład obciążenia na belkę', () => {
  it('cztery belki wokół płyty niosą razem całe jej obciążenie', () => {
    const [a, b, g] = [4.2, 6.8, 7.3];
    const naBelce = (L: number, poprzek: number) => suma(obciazeniaStropu(strop({ warstwy: [naM2('płyta', g)], rozklad: krzyzowo(poprzek) }), belka(L)));
    expect(2 * naBelce(a, b) + 2 * naBelce(b, a)).toBeCloseTo(g * a * b, 9);
  });

  it('druga płyta podwaja obciążenie, a każde przęsło dostaje własny trapez od podpory do podpory', () => {
    const s = (obustronnie: boolean) => strop({ warstwy: [naM2('płyta', 5)], rozklad: krzyzowo(4, obustronnie) });
    const b = belka(12, [0, 5, 12]);
    const stale = obciazeniaStropu(s(true), b).filter((o) => o.dzialanie === 'G');
    expect(stale.map((o) => [o.x1, o.x2, o.q1, o.q2])).toEqual([[0, 2, 0, 20], [2, 3, 20, 20], [3, 5, 20, 0], [5, 7, 0, 20], [7, 10, 20, 20], [10, 12, 20, 0]]);
    expect(suma(obciazeniaStropu(s(true), b))).toBeCloseTo(2 * suma(obciazeniaStropu(s(false), b)), 9);
  });

  it('na wsporniku obciążenie nie maleje do zera', () => {
    const o = obciazeniaStropu(strop({ warstwy: [naM2('płyta', 5)], rozklad: krzyzowo(4) }), belka(7, [0, 5.5]));
    expect(o.filter((v) => v.dzialanie === 'G').at(-1)).toMatchObject({ x1: 5.5, x2: 7, q1: 10, q2: 10 });
  });

  it('belka obciążona ze stropu daje te same wyniki co z wartościami wpisanymi wprost', () => {
    const p = zeStropem(strop({ ...ZAWARTOSC_STROPU.mieszkanie, rozklad: pasmo(5) }), belka(6));
    // Strop z lekkimi ściankami mówi przy okazji, że będą stały na belce, więc wpisany wprost potrzebuje osobnej odpowiedzi.
    const wprost: Projekt = { ...p, belka: { ...p.belka, przyrostGraniczny: 500 }, obciazenia: p.obciazenia.map((o) => ({ ...o, zeStropu: undefined }) as Obciazenie) };
    expect(policz(p).analiza.sprawdzenia).toEqual(policz(wprost).analiza.sprawdzenia);
    expect(zProjekt.parse(p).obciazenia).toEqual(p.obciazenia);
  });
});

describe('zmniejszenie obciążenia użytkowego, wzór (6.1)', () => {
  // Policzone ręcznie: 5/7·0,7 + 10/A.
  it.each([
    ['A-stropy', 20, 1], ['A-stropy', 40, 0.75], ['C3', 200, 0.6], ['D1', 100, 0.6], ['E1', 200, 1], ['F', 200, 1],
  ] as const)('%s, %d m² → %d', (uzytkowanie, A, wynik) => {
    expect(alfaA(uzytkowanie, A)).toBeCloseTo(wynik, 9);
  });

  it('działa dopiero po włączeniu, obejmuje ścianki i bierze powierzchnię najkrótszego przęsła', () => {
    const s = strop({ uzytkowanie: 'A-stropy', q: 2, scianki: 0.8, rozklad: pasmo(5) });
    const b = belka(14, [0, 6, 14]);
    expect(zbierzStrop(s, b).zmienne).toBeCloseTo(14, 9);
    // 6 m × 5 m = 30 m², αA = 0,5 + 10/30.
    expect(zbierzStrop({ ...s, redukcja: true }, b).zmienne).toBeCloseTo((0.5 + 1 / 3) * 14, 9);
  });
});

describe('ponowne wyliczenie', () => {
  const b = belka(6);
  const s = strop({ warstwy: [naM2('płyta', 5)], q: 3, rozklad: pasmo(4) });

  it('zostawia miejsce, mimośród i stronę działania, a zmienia wartość', () => {
    const [g, q] = obciazeniaStropu(s, b);
    const ruszone: Obciazenie[] = [{ ...g!, x1: 1, mimosrod: 120, poziom: 'dolna_polka' }, q!];
    const [nowe] = obciazeniaStropu({ ...s, rozklad: pasmo(6) }, b, ruszone);
    expect(nowe).toMatchObject({ x1: 1, x2: 6, mimosrod: 120, poziom: 'dolna_polka', q1: 30, q2: 30 });
  });

  it('rozpoznaje wartość zmienioną poza stropem', () => {
    const o = obciazeniaStropu(s, b);
    expect(zgodneZeStropem(s, b, o)).toBe(true);
    expect(zgodneZeStropem(s, b, o.map((v, i) => (i === 0 ? { ...v, q1: 19 } : v)))).toBe(false);
    expect(zgodneZeStropem(s, b, o.slice(1))).toBe(false);
  });
});

describe('dane zgodne z research/dane/obciazenia.json', () => {
  it('ciężary warstw', () => {
    const wzor: Record<(typeof MATERIALY_WARSTW)[number]['nazwa'], string> = {
      Żelbet: 'Żelbet (beton zwykły + 1 kN/m3 na zbrojenie)', Beton: 'Beton zwykły niezbrojony', Jastrych: 'Zaprawa cementowa', Styropian: 'Styropian',
      'Wełna twarda': 'Wełna mineralna, płyta twarda', Płytki: 'Płytki podłogowe ceramiczne', Parkiet: 'Dąb (parkiet), drewno powietrznosuche',
      Lastryko: 'Lastryko', Granit: 'Granit', 'Asfalt lany': 'Asfalt lany', Papa: 'Papa, lepik', Tynk: 'Zaprawa/tynk cementowo-wapienny', 'Tynk gipsowy': 'Tynk gipsowy bez piasku',
    };
    const zPliku = new Map(dane.ciezary_objetosciowe.map((c) => [c.material, c.gamma_kN_m3]));
    expect(MATERIALY_WARSTW.map((m) => [m.nazwa, m.ciezar])).toEqual(MATERIALY_WARSTW.map((m) => [m.nazwa, zPliku.get(wzor[m.nazwa])]));
    expect(STROPY_GESTOZEBROWE.map((m) => m.g)).toEqual(dane.stropy_gestozebrowe.map((m) => m.ciezar_kN_m2));
  });

  it('obciążenia użytkowe i ścianki', () => {
    const zPliku = new Map(dane.kategorie_uzytkowe.map((k) => [k.kategoria, k]));
    for (const id of UZYTKOWANIA) {
      const k = zPliku.get(id)!;
      expect({ id, q: OPIS_UZYTKOWANIA[id].q, zakres: OPIS_UZYTKOWANIA[id].zakres, pl: OPIS_UZYTKOWANIA[id].zalacznikPL })
        .toEqual({ id, q: k.qk_zalecane_EN_kN_m2, zakres: k.qk_zakres_kN_m2, pl: k.qk_zalacznik_PL_kN_m2 });
    }
    expect(SCIANKI.map((v) => [v.doCiezaru, v.q])).toEqual(dane.sciany_dzialowe_przestawne.map((v) => [v.ciezar_sciany_do_kN_m, v.qk_kN_m2]));
  });

  it('gotowy strop mieszkania waży tyle co płyta 180 mm z podłogą i tynkiem', () => {
    const zestaw = (nazwa: string) => dane.warstwy_typowe.find((z) => z.nazwa === nazwa)!.suma_kN_m2;
    expect(ZAWARTOSC_STROPU.mieszkanie.warstwy.reduce((r, v) => r + ciezarWarstwy(v), 0))
      .toBeCloseTo(zestaw('Płyta żelbetowa 180 mm') + zestaw('Podłoga mieszkalna z tynkiem sufitu'), 2);
  });
});
