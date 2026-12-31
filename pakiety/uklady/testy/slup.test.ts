/** Słup jako element układu: siły, długość wyboczeniowa trzema drogami, przechył i zapis w dokumencie. */
import { describe, expect, it } from 'vitest';
import {
  dobierzZbrojenieSlupa, ID_SLUPA, krokiSlupaUkladu, policzSlupUkladu, slupNaPodporach, slupZSilami, wczytajDokument, zbudujGotowy, zUklad, type ElementSlup, type KoniecSlupa, type SlupUkladu, type Uklad,
} from '../src/index.ts';

const PRZEKROJ = { ksztalt: 'prostokat', b: 300, h: 400 } as const;
const policz = (u: Uklad, id = ID_SLUPA): SlupUkladu => {
  const wynik = policzSlupUkladu(u, id);
  if (!wynik.ok) throw new Error(wynik.uwagi[0]!.tresc);
  return wynik;
};
const wzor = slupZSilami({ wysokosc: 3, przekroj: PRZEKROJ, l0: 3, sily: [{ nazwa: 'A', N: 1, M: [0, 0] }] }).elementy![0] as ElementSlup;
/** Słup w gotowej ramie, z siłami z normy. */
const wRamie = (rama: Uklad, prety: string[], reszta: Partial<ElementSlup> = {}): Uklad => {
  const { wyboczenie: _, udzialDlugotrwaly: __, zestawy: ___, ...e } = wzor;
  return zUklad.parse({ ...rama, elementy: [{ ...e, id: 'S', prety, ...reszta }] });
};
const rama = zbudujGotowy('ramaWielopietrowa', { przesla: 2, pietra: 3 });

describe('słup z wpisanymi siłami', () => {
  it('oddaje dokładnie te siły, które ktoś wpisał', () => {
    const { dane } = policz(slupZSilami({ wysokosc: 3.75, przekroj: PRZEKROJ, l0: { pion: 3.2, bok: 2.8 }, stezony: false, sily: [{ nazwa: 'N max', N: 1620, M: [38.5, -20], Mbok: [5, 10] }, { nazwa: 'M max', N: 900, M: [60, 0] }] }));
    const [a, b] = dane.zestawy;
    expect(a!.N).toBeCloseTo(1620, 6);
    expect([a!.pion.koniec, a!.pion.poczatek, a!.bok.koniec, a!.bok.poczatek].map((v) => Math.round(v * 1e6) / 1e6)).toEqual([38.5, -20, 5, 10]);
    expect(a!.pion.miedzy).toBeNull();
    expect(b!.nazwa).toBe('M max');
    expect(dane.kierunki).toMatchObject({ pion: { l0: 3.2, stezony: false }, bok: { l0: 2.8, stezony: false } });
  });
  it('okrągły słup też', () => {
    const { wynik } = policz(slupZSilami({ wysokosc: 3, przekroj: { ksztalt: 'kolo', srednica: 400 }, l0: 3, sily: [{ nazwa: 'A', N: 1000, M: [50, 50] }] }));
    expect(wynik.geometria.prety).toHaveLength(6);
    expect(wynik.zestawy[0]!.ukosne.a).toBe(2);
  });
});

describe('długość wyboczeniowa słupa na własnych podporach', () => {
  it.each<[string, 'przegub' | 'utwierdzony', KoniecSlupa, string, number, boolean, number]>([
    ['a', 'przegub', 'przegub', 'a', 1, true, 1], ['b', 'utwierdzony', 'wolny', 'b', 2, false, 2], ['c', 'utwierdzony', 'przegub', 'c', 0.7, true, Math.PI / 4.493409457909064],
    ['d', 'utwierdzony', 'utwierdzony', 'd', 0.5, true, 0.5], ['e', 'utwierdzony', 'przesuwny', 'e', 1, false, 1],
  ])('schemat %s z rysunku 5.7', (_, dol, gora, nazwa, beta, stezony, dokladnie) => {
    const { dlugosci } = policz(slupNaPodporach({ wysokosc: 4, przekroj: PRZEKROJ, dol, gora, sily: [{ nazwa: 'A', N: 500, H: gora === 'przegub' ? 0 : 5 }] }));
    for (const d of Object.values(dlugosci)) {
      expect(d.tablica.schemat).toBe(nazwa);
      expect(d.stezony).toBe(stezony);
      expect(d.l0).toBeCloseTo(4 * beta, 10);
      expect(d.silaKrytyczna!.l0).toBeCloseTo(4 * dokladnie, 6);
      // Wzory (5.15) i (5.16) z najmniejszą podatnością 0,1 są po bezpiecznej stronie.
      expect(d.wezly!.l0).toBeGreaterThanOrEqual(4 * dokladnie - 1e-9);
    }
  });
  it('sprężysta stopa: k = θ/M · EI/l', () => {
    const u = slupNaPodporach({ wysokosc: 4, przekroj: PRZEKROJ, dol: 'utwierdzony', gora: 'przegub', sily: [{ nazwa: 'A', N: 500 }] });
    const podatna = zUklad.parse({ ...u, wezly: u.wezly.map((q) => (q.id === 'dol' ? { ...q, podpora: { wiezy: { ...q.podpora!.wiezy, wokolZ: { sztywnosc: 20_000 } } } } : q)) });
    const { pion } = policz(podatna).dlugosci;
    const EI = pion.silaKrytyczna!.EI;
    expect(pion.wezly!.konce[0].k).toBeCloseTo(EI / 4 / 20_000, 8);
    expect(pion.tablica).toMatchObject({ schemat: 'f', od: 0.5, do: 1, l0: null });
    expect(pion.l0).toBe(4);
  });
});

describe('słup w ramie', () => {
  it('siły w zestawach to suma przypadków z ich mnożnikami, a zestawy nazywają się jak na zajęciach', () => {
    const s = policz(wRamie(rama, ['Słup B1']), 'S');
    const { zestawy } = s.dane;
    expect(zestawy[0]!.nazwa).toMatch(/^Największa siła/);
    expect(zestawy[0]!.N).toBeCloseTo(Math.max(...zestawy.map((z) => z.N)), 6);
    for (const nazwa of [/największy moment wokół osi y/i, /najmniejszy moment wokół osi y/i, /najmniejsza siła/i]) expect(zestawy.some((z) => nazwa.test(z.nazwa)), `${nazwa}`).toBe(true);
    const momenty = (z: (typeof zestawy)[number]) => [z.pion.poczatek, z.pion.koniec];
    const najwiekszy = Math.max(...zestawy.filter((z) => /największy moment wokół osi y/i.test(z.nazwa)).flatMap(momenty));
    expect(najwiekszy).toBeCloseTo(Math.max(...zestawy.flatMap(momenty)), 6);
    expect(zestawy.every((z) => z.prawieStale !== null)).toBe(true);
    expect(zestawy[0]!.prawieStale!.N).toBeLessThan(zestawy[0]!.N);
    expect(s.mnozniki).toHaveLength(zestawy.length);
  });
  it('rama przesuwna jest poznana sama, a z podporą na każdym piętrze jest stężona', () => {
    const przesuwna = policz(wRamie(rama, ['Słup B1']), 'S').dlugosci.pion;
    expect(przesuwna.stezony).toBe(false);
    expect(przesuwna.l0).toBeGreaterThan(przesuwna.l);
    const trzymana = zUklad.parse({ ...rama, wezly: rama.wezly.map((q) => (q.id.startsWith('C') && !q.podpora ? { ...q, podpora: { wiezy: { x: 'zablokowany', y: 'wolny', z: 'wolny', wokolX: 'wolny', wokolY: 'wolny', wokolZ: 'wolny' } } } : q)) });
    const stezona = policz(wRamie(trzymana, ['Słup B1']), 'S').dlugosci.pion;
    expect(stezona.stezony).toBe(true);
    expect(stezona.l0).toBeLessThan(stezona.l);
    expect(stezona.l0).toBeGreaterThan(0.5 * stezona.l);
    expect(stezona.silaKrytyczna!.l0).toBeLessThan(stezona.l);
  });
  it('podatność węzła: rygle trzymają go sztywnością między 3EI/l a 4EI/l, a sąsiedni słup dolicza się do słupa', () => {
    const { konce } = policz(wRamie(rama, ['Słup A1'], { sztywnoscRygli: 1 }), 'S').dlugosci.pion.wezly!;
    expect(konce[0].k).toBe(0);
    expect(konce[1].sasiad).toBe('Słup A2');
    const { E, I } = (() => { const { model } = policz(wRamie(rama, ['Słup A1']), 'S').rama; return model.prety.find((q) => q.dane.id === 'Rygiel AB1')!.cechy; })();
    const l = 6;
    const dlugosc = Math.abs(rama.wezly.find((q) => q.id === 'B1')!.x - rama.wezly.find((q) => q.id === 'A1')!.x) || l;
    const beta = (konce[1].trzymaja[0]!.sztywnosc * dlugosc) / (E * I);
    expect(beta).toBeGreaterThan(3);
    expect(beta).toBeLessThan(4);
    const slabsze = policz(wRamie(rama, ['Słup A1']), 'S').dlugosci.pion.wezly!.konce[1];
    // Dalszy koniec rygla trzymają słupy, które zostają całe, więc podatność rośnie trochę mniej niż dwa razy.
    expect(slabsze.k / konce[1].k).toBeGreaterThan(1.9);
    expect(slabsze.k / konce[1].k).toBeLessThan(2);
  });
  it('z płaszczyzny płaskiej ramy program mówi, co przyjął', () => {
    const { bok } = policz(wRamie(rama, ['Słup B1']), 'S').dlugosci;
    expect(bok).toMatchObject({ droga: 'przyjeta', stezony: true, wezly: null });
    expect(bok.uwagi[0]).toContain('l₀ = l');
    expect(policz(wRamie(rama, ['Słup B1'], { wyboczenie: { bok: { l0: 2.1 } } }), 'S').dlugosci.bok).toMatchObject({ droga: 'podana', l0: 2.1, uwagi: [] });
  });
  it('przechył zamiast mimośrodu: siły poziome θ·N na każdym piętrze, a słup nie dostaje imperfekcji drugi raz', () => {
    const s = policz(wRamie(rama, ['Słup B1'], { imperfekcja: 'przechyl' }), 'S');
    expect(s.przechyl!.m).toBe(3);
    expect(s.wynik.zestawy.every((z) => z.kierunki.pion.mimosrody.ei === 0)).toBe(true);
    const bez = policz(wRamie(rama, ['Słup B1'], { imperfekcja: 'mimosrod' }), 'S');
    // Prosta, krzywa w prawo i krzywa w lewo, każda ze swoimi najgorszymi układami.
    expect(new Set(s.strony)).toEqual(new Set(['prosta', 'prawo', 'lewo']));
    expect(s.dane.zestawy).toHaveLength(3 * bez.dane.zestawy.length);
    const pierwszy = (strona: string) => s.dane.zestawy[s.strony.findIndex((v) => v === strona)]!;
    const [prosto, prawo, lewo] = [pierwszy('prosta'), pierwszy('prawo'), pierwszy('lewo')];
    expect(prosto.pion.koniec).toBeCloseTo(bez.dane.zestawy[0]!.pion.koniec, 9);
    expect((prawo.pion.koniec + lewo.pion.koniec) / 2).toBeCloseTo(prosto.pion.koniec, 6);
    expect(Math.abs(prawo.pion.koniec - lewo.pion.koniec)).toBeGreaterThan(0.01);
    expect([prosto, prawo, lewo].map((z) => z.nazwa.split(', ').at(-1))).toEqual(['rama prosta', 'przechył w prawo', 'przechył w lewo']);
    const kroki = krokiSlupaUkladu(s);
    expect(kroki.map((r) => r.id)).toContain('przechyl');
  });
  it('słup w przestrzeni ma długość wyboczeniową w obu płaszczyznach', () => {
    const szkielet = zbudujGotowy('ramaWielopietrowa', { przesla: 2, pietra: 2, ramy: 3 });
    const s = policz(wRamie(szkielet, ['Słup B1/2']), 'S');
    for (const d of Object.values(s.dlugosci)) {
      expect(d.wezly).not.toBeNull();
      expect(d.porownanie).not.toBeNull();
      expect(d.stezony).toBe(false);
    }
  });
  it('słup przez dwa piętra to jeden element', () => {
    const s = policz(wRamie(rama, ['Słup B1', 'Słup B2']), 'S');
    expect(s.dane.l).toBeCloseTo(2 * Math.abs(rama.wezly.find((q) => q.id === 'B1')!.y), 9);
    expect(s.dane.zestawy[0]!.pion.miedzy).not.toBeNull();
  });
});

describe('przebieg i dobór', () => {
  it('rozdziały w kolejności z zajęć', () => {
    const s = policz(wRamie(rama, ['Słup B1']), 'S');
    const kroki = krokiSlupaUkladu(s);
    expect(kroki.map((r) => r.id)).toEqual(['slup-dane', 'slup-sily', 'dlugoscWyboczeniowa', 'slup-smuklosc', 'slup-imperfekcje', 'slup-momenty', 'slup-zbrojenie', 'slup-nosnosc', 'slup-ukosne', 'slup-scinanie', 'slup-rysy', 'slup-konstrukcja']);
    for (const k of kroki.flatMap((r) => r.czesci).flatMap((c) => c.kroki)) expect(`${k.wynik} ${k.podstawienie} ${k.opis}`).not.toMatch(/NaN|undefined/);
    const l0 = kroki.find((r) => r.id === 'dlugoscWyboczeniowa')!.czesci.filter((c) => c.nazwa.startsWith('Do obliczeń'));
    expect(l0[0]!.kroki[0]!.wynik).toBe(s.dane.kierunki.pion.l0);
  });
  it('dobór nie potrzebuje ramy', () => {
    const s = policz(slupZSilami({ wysokosc: 3.5, przekroj: { ksztalt: 'prostokat', b: 350, h: 350 }, l0: 3, sily: [{ nazwa: 'A', N: 1400, M: [90, -40] }] }));
    expect(dobierzZbrojenieSlupa(s).propozycje.length).toBeGreaterThan(0);
  });
});

describe('dokument', () => {
  const zle = (u: unknown) => { const r = zUklad.safeParse(u); return r.success ? [] : r.error.issues.map((i) => i.message); };
  it('zapis i odczyt oddają to samo', () => {
    const u = slupNaPodporach({ wysokosc: 4, przekroj: { ksztalt: 'kolo', srednica: 400 }, dol: 'utwierdzony', gora: 'wolny', sily: [{ nazwa: 'A', N: 500, H: 5, M: 10 }] });
    expect(wczytajDokument(JSON.parse(JSON.stringify(u)))).toEqual({ rodzaj: 'uklad', uklad: u });
  });
  it('pręty na bokach w okrągłym słupie i słup z teownika są odrzucone zdaniem', () => {
    const u = slupZSilami({ wysokosc: 4, przekroj: { ksztalt: 'kolo', srednica: 400 }, l0: 4, sily: [{ nazwa: 'A', N: 500, M: [0, 0] }] });
    expect(zle({ ...u, elementy: [{ ...u.elementy![0]!, zbrojenie: wzor.zbrojenie }] })[0]).toContain('okrągły');
    expect(zle({ ...u, przekroje: [{ id: 'slup', rodzaj: 'ksztalt', ksztalt: { ksztalt: 'teowy', bw: 250, h: 600, bf: 1000, hf: 120, polka: 'gora' } }] })[0]).toContain('prostokątnego albo okrągłego');
    expect(zle({ ...u, elementy: [{ ...u.elementy![0]!, prety: ['brak'] }] })[0]).toContain('którego nie ma');
  });
  it('belka nie bierze okrągłego przekroju', () => {
    const u = slupZSilami({ wysokosc: 4, przekroj: { ksztalt: 'kolo', srednica: 400 }, l0: 4, sily: [{ nazwa: 'A', N: 500, M: [0, 0] }] });
    const { zbrojenie: _, ...e } = u.elementy![0] as ElementSlup;
    expect(zle({ ...u, elementy: [{ ...e, rodzaj: 'belka', zbrojenie: { otulina: 25, prety: [], strzemiona: [], polki: null } }] }).join(' ')).toContain('kształtu przekroju');
  });
});
