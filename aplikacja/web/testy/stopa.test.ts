/** Stopa na ekranie: przeciągnięta siła trafia tam, gdzie ją puszczono, a żadna zmiana nie psuje dokumentu. */
import { describe, expect, it } from 'vitest';
import { odporGruntu, type SilyStopy, type ZestawSilStopy } from '@strzemie/silnik';
import { przykladoweZbrojenie, wczytajDokument, type Uklad } from '@strzemie/uklady';
import {
  ksztalt, ktoreSily, policzona, slupZ, startowaStopa, stopaPodSlup, stopaZ, ustawBok, ustawGlebokosc, ustawKsztalt, ustawMimosrod, ustawPrzesuniecie, ustawSlup, ustawWysokosc, wysokosc, zmienElement,
} from '../src/stopa/model.ts';
import { obwodNaRysunku, odSlupa } from '../src/stopa/obwod.ts';
import { obraz, przechyl } from '../src/stopa/przestrzen.ts';
import { podSila, przesunSile, przesunSlup, rozciagnij } from '../src/stopa/ruchy.ts';
import { odpowiedz } from '../src/stopa/slowa.ts';

const dobra = (u: Uklad) => { const r = policzona(u); if (!r.ok) throw new Error(r.uwagi[0]!.tresc); return r; };
const mimosrod = (u: Uklad, nr: number) => dobra(u).wynik.kombinacje[nr]![ktoreSily(stopaZ(u))].efektywne.e;
const s = (V: number, ML = 0, MB = 0, HL = 0, HB = 0): SilyStopy => ({ V, H: { L: HL, B: HB }, M: { L: ML, B: MB } });
const zestaw = (sily: ZestawSilStopy['sily'], id = 'z1'): ZestawSilStopy => ({ id, nazwa: id, sytuacja: 'trwala', sily });
const poprawny = (u: Uklad) => expect(wczytajDokument(JSON.parse(JSON.stringify(u))).rodzaj).toBe('uklad');
/** Zawsze te same liczby od 0 do 1. */
const losowe = (ziarno: number) => () => { ziarno = (ziarno * 48271) % 2147483647; return ziarno / 2147483647; };

describe('siła w ręku', () => {
  const u = startowaStopa();
  it.each([
    ['stałe i zmienne', u, 0], ['samo stałe', u, 2], ['w kombinacji z mniejszym stałym', u, 1],
    ['moment głównie od zmiennych', zmienElement(u, { sily: [zestaw({ rodzaj: 'charakterystyczne', stale: s(480, 5), zmienne: s(170, 90) })] }), 0],
    ['siły obliczeniowe', zmienElement(u, { sily: [zestaw({ rodzaj: 'obliczeniowe', razem: s(900, 60) })] }), 0],
    ['opór dopuszczalny, czyli siły charakterystyczne', zmienElement(u, { grunt: { rodzaj: 'opor', q: 200, wartosc: 'dopuszczalny' } }), 0],
    ['obliczeniowe przy oporze dopuszczalnym', zmienElement(u, { grunt: { rodzaj: 'opor', q: 200, wartosc: 'dopuszczalny' }, sily: [zestaw({ rodzaj: 'obliczeniowe', razem: s(900, 60) })] }), 0],
  ] as const)('%s: wypadkowa staje tam, gdzie wskazała ręka', (_, stopa, nr) => {
    for (const cel of [{ L: 0.31, B: -0.22 }, { L: 0, B: 0 }, { L: -0.6, B: 0.4 }]) {
      const e = mimosrod(ustawMimosrod(stopa, nr, cel), nr);
      expect(e.L).toBeCloseTo(cel.L, 2);
      expect(e.B).toBeCloseTo(cel.B, 2);
    }
  });

  it('wartości V i H zostają, a siła nie wypada poza stopę', () => {
    const po = ustawMimosrod(u, 0, { L: 9, B: 0 });
    const [przed, teraz] = [stopaZ(u).sily![0]!.sily, stopaZ(po).sily![0]!.sily];
    if (przed.rodzaj !== 'charakterystyczne' || teraz.rodzaj !== 'charakterystyczne') throw new Error();
    expect([teraz.stale.V, teraz.stale.H, teraz.zmienne]).toEqual([przed.stale.V, przed.stale.H, przed.zmienne]);
    expect(mimosrod(po, 0).L).toBeLessThan(1.3);
  });

  it('przy osi przeskakuje na nią', () => {
    const przed = { u, obwod: null };
    const e = mimosrod(u, 0);
    expect(mimosrod(przesunSile(przed, 0, { L: -e.L + 0.02, B: 0 }, 0.03), 0).L).toBeCloseTo(0, 2);
    expect(mimosrod(przesunSile(przed, 0, { L: -e.L + 0.04, B: 0 }, 0.03), 0).L).toBeCloseTo(0.04, 2);
  });
});

describe('słup w ręku', () => {
  it('w miejscu pod siłą nacisk jest wszędzie równy', () => {
    const u = startowaStopa();
    const p = podSila(u, 0)!;
    const po = ustawPrzesuniecie(u, p);
    const { odpor } = dobra(po).wynik.kombinacje[0]!.obliczeniowe.efektywne;
    expect(odpor!.max - odpor!.min).toBeLessThan(2);
    // Przeciągnięty w pobliże sam tam wskakuje.
    expect(stopaZ(przesunSlup({ u, obwod: null }, 0, { L: p.L + 0.02, B: 0 }, 0.03, false)).stopa.przesuniecie.L).toBeCloseTo(p.L, 3);
  });
  it('krawędzie rozchodzą się w obie strony, więc słup zostaje na środku', () => {
    const u = startowaStopa();
    expect(stopaZ(rozciagnij({ u, obwod: null }, 'L', 0.2, false)).stopa).toMatchObject({ stopnie: [{ L: 3, B: 2 }], przesuniecie: { L: 0, B: 0 } });
  });
});

it('tysiąc przypadkowych zmian: stopę zawsze da się policzyć i zapisać', () => {
  const r = losowe(7);
  let u = startowaStopa();
  const miedzy = (a: number, b: number) => a + (b - a) * r();
  const zmiany: ((q: Uklad) => Uklad)[] = [
    (q) => ustawBok(q, 'L', miedzy(-1, 6), Math.floor(r() * stopaZ(q).stopa.stopnie.length)), (q) => ustawBok(q, 'B', miedzy(-1, 6), Math.floor(r() * stopaZ(q).stopa.stopnie.length)),
    (q) => ustawWysokosc(q, miedzy(-1, 3), Math.floor(r() * stopaZ(q).stopa.stopnie.length)), (q) => ustawGlebokosc(q, miedzy(0, 4)), (q) => ustawPrzesuniecie(q, { L: miedzy(-2, 2), B: miedzy(-2, 2) }),
    (q) => ustawSlup(q, r() < 0.3 ? { ksztalt: 'kolo', srednica: miedzy(100, 3000) } : { ksztalt: 'prostokat', L: miedzy(100, 3000), B: miedzy(100, 3000) }),
    (q) => ustawKsztalt(q, (['plaska', 'schodkowa', 'lawa'] as const)[Math.floor(r() * 3)]!), (q) => ustawMimosrod(q, 0, { L: miedzy(-3, 3), B: miedzy(-3, 3) }),
  ];
  for (let i = 0; i < 1000; i++) {
    u = zmiany[Math.floor(r() * zmiany.length)]!(u);
    const { wynik } = dobra(u);
    expect(wynik.kombinacje.length).toBeGreaterThan(0);
    // Zdanie nigdy nie obiecuje więcej, niż program sprawdza.
    expect(odpowiedz(policzona(u)).zdanie).not.toMatch(/(?<!nie )wytrzyma/i);
    if (i % 50 === 0) poprawny(u);
  }
});

it('ława ma siły na metr, a powrót do stopy wraca do sił ze słupa', () => {
  const lawa = ustawKsztalt(startowaStopa(), 'lawa');
  expect(ksztalt(stopaZ(lawa).stopa)).toBe('lawa');
  expect(slupZ(lawa)).toEqual({ ksztalt: 'prostokat', L: 1000, B: 250 });
  expect(odpowiedz(policzona(lawa)).zle).toBeNull();
  expect(stopaZ(ustawKsztalt(lawa, 'plaska'))).toEqual(stopaZ(startowaStopa()));
});

it('stopa startowa spełnia warunki, a osiadanie bez podanych warstw ma liczbę i mówi, skąd jest', () => {
  const { zdanie, pod } = odpowiedz(policzona(startowaStopa()));
  expect(zdanie).toBe('Stopa spełnia warunki');
  expect(pod).toMatch(/^Najbliżej granicy jest nacisk na grunt, \d+%\. Osiadanie, \d+,\d\u202Fmm, jest dla gruntu z tablic, bo nie podano warstw z badań\.$/);
});

const PRETY_SLUPA = { zbrojenie: przykladoweZbrojenie({ ksztalt: 'prostokat', b: 300, h: 450 }), stal: 'B500SP', wzdluzL: 'h' } as const;

describe('siły ze słupa', () => {
  const slup = { ksztalt: 'prostokat', L: 450, B: 300 } as const;
  it.each([100, 400, 1500, 4000])('V = %i kN: wymiary na początek są rozsądne, a pochodzenie i uwaga zostają w dokumencie', (V) => {
    const u = stopaPodSlup({ nazwa: 'Słup AB', slup, beton: 'C30/37', pretySlupa: PRETY_SLUPA, zestawy: [zestaw({ rodzaj: 'charakterystyczne', stale: s(V, V / 30), zmienne: s(V / 3, V / 60) }), zestaw({ rodzaj: 'charakterystyczne', stale: s(V / 2, V / 20), zmienne: s(0) }, 'z2')], uwaga: 'Słup jest przechyłowy.' });
    const { wynik } = dobra(u);
    expect(u.nazwa).toBe('Stopa, słup AB');
    expect(slupZ(u)).toEqual(slup);
    expect(stopaZ(u)).toMatchObject({ beton: 'C30/37', skadSily: { nazwa: 'Słup AB', uwaga: 'Słup jest przechyłowy.' } });
    const nacisk = wynik.sprawdzenia.find((q) => q.id === 'naprezeniePodStopa')!.wytezenie;
    expect(nacisk).toBeGreaterThan(0.4);
    expect(nacisk).toBeLessThan(1.35);
    poprawny(u);
  });
});

describe('rysunek', () => {
  const u = startowaStopa();
  it('przechył podnosi tylko to, co się oderwało, a sztywna stopa zostaje płaska', () => {
    const o = obraz(ustawMimosrod(u, 0, { L: 0.8, B: 0 }), 0);
    const P = przechyl(o, 300, true);
    const y = (x: number) => P({ x, y: 0, z: 0 }).y;
    const { plaszczyzna } = o.odpor!;
    const granica = -plaszczyzna.p0 / plaszczyzna.L;
    expect(y(granica)).toBeCloseTo(0, 9);
    expect(y(-1.3)).toBeGreaterThan(0);
    expect(y(1.3)).toBeLessThan(0);
    expect(y(0)).toBeCloseTo((y(-1.3) + y(1.3)) / 2, 9);
    expect(przechyl(o, 300, false)({ x: 1, y: 2, z: 3 })).toEqual({ x: 1, y: 2, z: 3 });
  });
  it('nacisk na rysunku to ten sam odpór, który liczy silnik', () => {
    const { odpor, sila } = obraz(u, 0);
    expect(odporGruntu({ L: 2.6, B: 2 }, sila!.V, sila!.e)!.max).toBeCloseTo(odpor!.max, 9);
  });
  it('obwód bez wskazania to najgorszy, a wskazany nie wychodzi poza 2d', () => {
    const o = obraz(u, null);
    const naj = obwodNaRysunku(o, null)!;
    expect(naj.o.a).toBe(naj.najgorszy);
    const daleki = obwodNaRysunku(o, 99)!;
    expect(daleki.o.a).toBeCloseTo(2 * daleki.d, 9);
    expect(daleki.o.wytezenie).toBeLessThanOrEqual(naj.o.wytezenie);
  });
  it('odległość od słupa: ze ściany, z rogu, ze środka i od koła', () => {
    const p = { bok: { L: 0.4, B: 0.6 }, promien: null };
    const zero = { L: 0, B: 0 };
    expect(odSlupa(p, zero, { L: 0.5, B: 0 })).toBeCloseTo(0.3, 9);
    expect(odSlupa(p, zero, { L: 0.5, B: 0.7 })).toBeCloseTo(0.5, 9);
    expect(odSlupa(p, zero, zero)).toBeCloseTo(-0.2, 9);
    expect(odSlupa({ bok: p.bok, promien: 0.25 }, { L: 1, B: 0 }, { L: 1.3, B: 0.4 })).toBeCloseTo(0.25, 9);
  });
  it('wysokość to suma stopni', () => expect(wysokosc(stopaZ(ustawKsztalt(u, 'schodkowa')).stopa)).toBeCloseTo(0.5, 9));
});
