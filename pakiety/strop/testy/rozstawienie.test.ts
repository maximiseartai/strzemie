/** Rozstawienie z rzutu: rozpiętości, wymiary wstępne, beton i pełna teczka, w której wszystko dochodzi do gruntu. */
import { describe, expect, it } from 'vitest';
import {
  bilans, drogaDoGruntu, dwaWarianty, policzSily, policzWariant, silySztuki, skrajneStyku, teczkaZRzutu, zalozeniaDomyslne, zawyzenie, zdanieZawyzenia, zTeczka, type Element, type Hala, type Rzut,
} from '../src/index.ts';

const hala = (dlugosc: number, szerokosc: number, brzeg: Hala['brzeg'] = 'sciany'): Hala => ({ dlugosc, szerokosc, brzeg });
const z = zalozeniaDomyslne();
const HALE = [hala(27, 18), hala(27, 18, 'slupy'), hala(13.5, 12.4), hala(40, 21, 'slupy'), hala(20, 11)];
const RZUTY: Rzut[] = HALE.flatMap((h) => dwaWarianty(h));

describe('wariant', () => {
  it('ma rozpiętości z dwóch siatek linii, a w obu wariantach różne kierunki', () => {
    const [a, b] = dwaWarianty(hala(27, 18));
    expect([a.podciagi, b.podciagi]).toEqual(['dlugosc', 'szerokosc']);
    const w = policzWariant({ ...a, osieZeber: [2, 4.5, 6.75], osieSlupow: [6.75], osiePodciagow: [6] }, z);
    expect(w.rozpietosci).toEqual({ plyta: [2, 2.5, 2.25, 20.25], zebro: [6, 12], podciag: [6.75, 20.25] });
  });

  it('wymiary wstępne wynikają ze smukłości i z momentu, a decyduje większa wysokość', () => {
    for (const r of RZUTY) {
      const { plyta, zebro, podciag } = policzWariant(r, z).wymiary;
      for (const w of [plyta, zebro, podciag]) expect(w.h).toBeGreaterThanOrEqual(Math.max(w.hSmuklosc, w.hMoment) - 1e-6);
      expect(plyta.h % 10).toBe(0);
      expect(podciag.h % 50).toBe(0);
      expect(zebro.h / zebro.b).toBeLessThanOrEqual(2.6);
    }
  });

  it('cięższa podłoga daje wyższy podciąg i większą stopę', () => {
    const r = dwaWarianty(hala(27, 18))[0];
    const [lekka, ciezka] = [policzWariant(r, z), policzWariant(r, { ...z, q: 10 })];
    expect(ciezka.wymiary.podciag.h).toBeGreaterThan(lekka.wymiary.podciag.h);
    expect(ciezka.wymiary.stopa.B).toBeGreaterThan(lekka.wymiary.stopa.B);
    expect(ciezka.beton.razem).toBeGreaterThan(lekka.beton.razem);
  });

  it('beton zgadza się z objętością policzoną z wymiarów', () => {
    const w = policzWariant({ ...hala(12, 12), podciagi: 'dlugosc', osiePodciagow: [6], osieSlupow: [6], osieZeber: [2, 4, 6, 8, 10] }, z);
    const { plyta, zebro, podciag } = w.wymiary;
    expect(w.ile).toEqual({ zebra: 5, podciagi: 1, slupy: 1 });
    expect(w.beton.plyta).toBeCloseTo(12 * 12 * plyta.h / 1000, 9);
    expect(w.beton.zebra).toBeCloseTo((5 * zebro.b * (zebro.h - plyta.h) * (12 - podciag.b / 1000)) / 1e6, 9);
    expect(w.beton.podciagi).toBeCloseTo((podciag.b * (podciag.h - plyta.h) * 12) / 1e6, 9);
  });

  it('mówi, gdy płyta pracowałaby w dwóch kierunkach i gdy nad słupem nie ma żebra', () => {
    const w = policzWariant({ ...hala(12, 9), podciagi: 'dlugosc', osiePodciagow: [4.5], osieSlupow: [5], osieZeber: [3, 6, 9] }, z);
    expect(w.uwagi.join(' ')).toMatch(/dwóch kierunkach/);
    expect(w.uwagi.join(' ')).toMatch(/Nad słupem nie ma żebra/);
  });
});

describe('teczka z rzutu', () => {
  it.each(RZUTY.map((r) => [`${r.dlugosc} × ${r.szerokosc} m, podciągi: ${r.podciagi}, brzeg: ${r.brzeg}`, r] as const))('%s', (_, r) => {
    const t = teczkaZRzutu(r, z);
    expect(zTeczka.safeParse(t).error?.issues ?? []).toEqual([]);
    const sily = policzSily(t);
    if (!sily.ok) throw new Error();
    expect(sily.uwagi).toEqual([]);

    const b = bilans(sily)!;
    expect(b.powielone).toEqual([]);
    expect(b.naGruncie.stale).toBeCloseTo(b.polozono.stale, 6);
    expect(b.naGruncie.zmienne).toBeCloseTo(b.polozono.zmienne, 6);
    expect(b.polozono.zmienne).toBeCloseTo(z.q * r.dlugosc * r.szerokosc, 6);
    expect(b.pozaTeczka === 0).toBe(r.brzeg === 'slupy');

    const w = policzWariant(r, z);
    for (const [x, zz] of [[0.31, 0.42], [0.77, 0.13], [0.5, 0.5]] as const) {
      const d = drogaDoGruntu(t, sily, { x: x * w.siatka.Lx, z: zz * w.siatka.Lz })!;
      expect(d.styki.filter((s) => !s.do).reduce((a, s) => a + s.udzial, 0)).toBeCloseTo(1, 9);
      expect(d.glowna.at(-1)!.do).toBeNull();
    }

    const slup = t.elementy.find((e): e is Extract<Element, { rodzaj: 'slup' }> => e.rodzaj === 'slup')!;
    for (let nr = 0; nr < (slup.ile ?? 1); nr++) expect(zawyzenie(silySztuki(sily, 'slup', nr)!.przekroje!, slup.slup.parametry).udzial).toBeGreaterThan(0.02);
  });

  it('mówi jednym zdaniem, o ile suma największych reakcji zawyża słup', () => {
    const sily = policzSily(teczkaZRzutu(dwaWarianty(hala(27, 18))[0], z));
    expect(zdanieZawyzenia(zawyzenie(silySztuki(sily, 'slup')!.przekroje!, z.parametry))).toMatch(/^Suma największych reakcji to 8\d\d kN, .* zawyża siłę o 9,0%\.$/);
  });

  it('położenia odtworzone z połączeń to siatka, z której powstała teczka', () => {
    const r = dwaWarianty(hala(27, 18, 'slupy'))[0];
    const { siatka: s } = policzWariant(r, z);
    const sily = policzSily(teczkaZRzutu(r, z));
    if (!sily.ok) throw new Error();
    s.zebra.forEach((x, nr) => expect(sily.polozenia.get(`zebro#${nr}`)).toMatchObject({ x: expect.closeTo(x, 9), z: expect.closeTo(0, 9), os: 'z' }));
    s.podciagi.forEach((v, nr) => expect(sily.polozenia.get(`podciag#${nr}`)).toMatchObject({ x: expect.closeTo(0, 9), z: expect.closeTo(v, 9), os: 'x' }));
    s.podciagi.forEach((v, k) => s.slupy.forEach((x, c) => expect(sily.polozenia.get(`slup#${k * s.slupy.length + c}`)).toMatchObject({ x: expect.closeTo(x, 9), z: expect.closeTo(v, 9) })));
  });

  it('po przesunięciu linii zostają przekroje i pręty, a zmieniają się rozpiętości', () => {
    const r = dwaWarianty(hala(27, 18))[0];
    const t = teczkaZRzutu(r, z);
    const zebro = (q: typeof t) => (q.elementy.find((e) => e.id === 'zebro') as Extract<Element, { rodzaj: 'belka' }>).projekt;
    const zmieniona = { ...t, elementy: t.elementy.map((e) => (e.rodzaj === 'belka' && e.id === 'zebro' ? { ...e, projekt: { ...e.projekt, przekroj: { ...e.projekt.przekroj, h: 600 } } } : e)) };
    const po = teczkaZRzutu({ ...r, osiePodciagow: [5, 12] }, z, zmieniona);
    expect(zebro(po).przekroj.h).toBe(600);
    expect(zebro(po).belka.podpory.map((p) => p.x)).toEqual([0, 5, 12, 18]);
    expect(policzSily(po).ok).toBe(true);
  });

  it('strop z równych pól: słup środkowy dostaje więcej niż z samej powierzchni', () => {
    const t = teczkaZRzutu({ ...hala(12, 12), podciagi: 'dlugosc', osiePodciagow: [6], osieSlupow: [6], osieZeber: [2, 4, 6, 8, 10] }, z);
    const sily = policzSily(t);
    const max = skrajneStyku(silySztuki(sily, 'slup')!.przekroje!.gora.uklad).zmienne[0]!.max;
    // Dwa przęsła w obu kierunkach: reakcja środkowa 1,25 razy większa niż z pasma, w każdym kierunku.
    const zPola = z.q * 6 * 6;
    expect(max / zPola).toBeGreaterThan(1.25);
    expect(max / zPola).toBeLessThan(1.25 ** 2 * 1.02);
    const zPasma = policzSily({ ...t, ustawienia: { droga: 'pasmo', skladanie: 'uklad' } });
    expect(skrajneStyku(silySztuki(zPasma, 'slup')!.przekroje!.gora.uklad).zmienne[0]!.max).toBeCloseTo(zPola, 6);
  });
});
