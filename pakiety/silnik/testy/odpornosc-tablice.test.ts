import { describe, expect, it } from 'vitest';
import {
  analizujPlyte, betonKlasy, KLASY_TABLIC, nowaPlyta, odlegloscOsiSlupa, ogienPlyty, ogienSlupa, otulinaPlyty, sladPlyty, TABLICA_5_2A, TABLICA_5_8, type KlasaTablicy, type Krok, type Plyta,
} from '../src/index.ts';

type SlupWTablicy = Parameters<typeof ogienSlupa>[0];
const slup = (z: Partial<SlupWTablicy> = {}): SlupWTablicy => ({ b: 350, otulina: 30, strzemie: 8, srednica: 16, pretow: 4, zbrojenie: 0.01, l0: 2.8, l: 4, stezony: true, mimosrod: 0, wymagana: 60, ...z });
const plyta = (odpornosc: KlasaTablicy | undefined, zmien: (p: Plyta) => Plyta = (p) => p): Plyta => {
  const p = nowaPlyta();
  const L = 9.6;
  const [skrajna, posrednia] = p.belka.podpory as [Plyta['belka']['podpory'][number], Plyta['belka']['podpory'][number]];
  return zmien({
    ...p, ...(odpornosc && { odpornosc }), belka: { dlugosc: L, podpory: [0, 2.4, 4.8, 7.2, L].map((x, i) => ({ ...(i === 0 ? skrajna : posrednia), id: 'ABCDE'[i]!, x })) },
    obciazenia: p.obciazenia.map((o) => ({ ...o, x2: L })) as Plyta['obciazenia'], zbrojenie: { ...p.zbrojenie, prety: p.zbrojenie.prety.map((g) => ({ ...g, doX: L })) },
  });
};
const pozar = (p: Plyta) => { const w = analizujPlyte(p); if (!w.ok) throw new Error('płyta'); return { w, s: w.analiza.sprawdzenia.find((q) => q.id === 'pozar-plyta') }; };

describe('tablice przepisane z EN 1992-1-2:2004 i porównane z Concise Eurocode 2', () => {
  it('5.8: grubość, oś w płycie swobodnej i w ciągłej', () => {
    expect(Object.fromEntries(KLASY_TABLIC.map((k) => [k, Object.values(TABLICA_5_8[k])]))).toEqual({ 30: [60, 10, 10], 60: [80, 20, 10], 90: [100, 30, 15], 120: [120, 40, 20], 180: [150, 55, 30], 240: [175, 65, 40] });
  });
  it('5.2a przy wykorzystaniu 0,7: bok i oś', () => {
    expect(Object.fromEntries(KLASY_TABLIC.map((k) => [k, TABLICA_5_2A[k].map(({ b, a }) => `${b}/${a}`)]))).toEqual({
      30: ['200/32', '300/27'], 60: ['250/46', '350/40'], 90: ['350/53', '450/40'], 120: ['350/57', '450/51'], 180: ['450/70'], 240: [],
    });
  });
});

describe('słup', () => {
  it('między kolumnami tablicy odległość zmienia się po prostej, 5.2(12)', () => {
    expect(odlegloscOsiSlupa({ b: 300, pretow: 4, wymagana: 60 })).toBe(43);
    expect(odlegloscOsiSlupa({ b: 500, pretow: 4, wymagana: 60 })).toBe(40);
    expect(odlegloscOsiSlupa({ b: 240, pretow: 8, wymagana: 60 })).toBeNull();
  });
  it('kolumna z gwiazdkami liczy się dopiero od 8 prętów', () => {
    expect(odlegloscOsiSlupa({ b: 450, pretow: 4, wymagana: 90 })).toBe(53);
    expect(odlegloscOsiSlupa({ b: 450, pretow: 8, wymagana: 90 })).toBe(40);
    expect(ogienSlupa(slup({ b: 450, otulina: 60, wymagana: 120 })).opis).toContain('co najmniej 8 prętów');
  });
  it('350 × 350 z otuliną 30 ma R 60, a z otuliną 20 jeszcze nie', () => {
    expect(ogienSlupa(slup())).toMatchObject({ status: 'spelnione', wartosc: 60, granica: 60 });
    const zle = ogienSlupa(slup({ otulina: 20 }));
    expect(zle.status).toBe('przekroczone');
    expect(zle.opis).toContain('Zwiększ otulinę do 25 mm');
    expect(ogienSlupa(slup({ otulina: 25 })).status).not.toBe('przekroczone');
  });
  it.each([
    ['za długi', { l0: 3.5, l: 5 }], ['przechyłowy', { stezony: false }], ['z dużym mimośrodem', { mimosrod: 0.2 }], ['z 4% stali', { zbrojenie: 0.04 }],
  ])('słupa, który jest %s, tablica nie obejmuje, więc zostaje pytanie, a nie wynik', (_, zmiana) => {
    const kroki: Krok[] = [];
    expect(ogienSlupa(slup(zmiana), kroki)).toMatchObject({ status: 'nieDotyczy', przyjete: 'slup.odpornosc', wytezenie: Infinity });
    expect(kroki).toEqual([]);
  });
  it('od R 60 stężony słup liczy najwyżej 0,7 wysokości, a przy R 30 pełną długość', () => {
    expect(ogienSlupa(slup({ l0: 4, l: 4 })).status).toBe('spelnione');
    expect(ogienSlupa(slup({ l0: 4, l: 4, wymagana: 30 })).przyjete).toBe('slup.odpornosc');
  });
});

describe('płyta', () => {
  it('bez wybranej klasy nie ma o pożarze ani słowa', () => expect(pozar(plyta(undefined)).s).toBeUndefined());
  it('ciągła bierze kolumnę 4, a jednoprzęsłowa i z dwoma przęsłami kolumnę 3', () => {
    const os = (p: Plyta) => { const { w } = pozar(p); return sladPlyty(w, 'pozar-plyta').find((k) => k.symbol === 'a_{min}')!.wynik; };
    expect(os(plyta(60))).toBe(10);
    expect(os({ ...nowaPlyta(), odpornosc: 60 })).toBe(20);
    expect(os(plyta(60, (p) => ({ ...p, materialy: { ...p.materialy, stalPodluzna: 'B500A' } })))).toBe(20);
    expect(os(plyta(90))).toBe(30);
  });
  it('za cienka płyta i za płytkie pręty to dwie różne rady', () => {
    expect(ogienPlyty({ grubosc: 100, otulina: 20, srednica: 8, wymagana: 120, jakSwobodna: 'klasaPonad60' }).opis).toBe('Płyta ma mieć co najmniej 120 mm. Osie prętów dolnych leżą 24 mm od spodu, a potrzeba 40 mm. Zwiększ otulinę do 40 mm. To wymagania tablicy dla REI 120.');
  });
  it('odporność nie zabiera płycie zwolnienia ze sprawdzania rys', () => {
    const rysa = (p: Plyta) => pozar(p).w.analiza.sprawdzenia.find((s) => s.id === 'sgu-rysa')?.status;
    expect(rysa(plyta(240))).toBe(rysa(plyta(undefined)));
  });
  it('wymagana otulina jest ta sama w składnikach i w warunku', () => {
    for (const kruszywo of [16, 40]) {
      const p = plyta(60, (q) => ({ ...q, materialy: { ...q.materialy, kruszywo } }));
      expect(otulinaPlyty(p, betonKlasy(p.materialy.beton).fck).wymagana).toBe(pozar(p).w.analiza.sprawdzenia.find((s) => s.id === 'plyta-otulina')!.granica);
    }
  });
});
