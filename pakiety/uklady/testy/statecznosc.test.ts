/**
 * Siła krytyczna i drugi rząd: wzory zamknięte, zadanie z zajęć w Poznaniu i prawa, które muszą działać zawsze.
 * Losowe ramy porównuje z OpenSees `weryfikacja/slupy/porownaj.ts`.
 */
import { describe, expect, it } from 'vitest';
import { drugiRzad, policzUklad, powiekszenieMomentu, przechylRamy, rozdzialDrugiegoRzedu, rozdzialSilyKrytycznej, skrajne, wyboczenie, zbudujGotowy, zUklad, type DrugiRzad, type Uklad } from '../src/index.ts';
import { macierzPreta } from '../src/statyka/pret.ts';
import { macierzGeometryczna, macierzZSila } from '../src/statyka/pret-sciskany.ts';
import { EI, HAK, p, policz, trzyma, uklad, UTWIERDZENIE, w, type Obc } from './pomoc.ts';

const L = 5;
const EULER = (Math.PI ** 2 * EI) / L ** 2;
const ryzel = (P: number): Obc => ({ rodzaj: 'silaWezla', wezel: 'B', P });
const slup = (dol: Parameters<typeof trzyma>[0], gora: Parameters<typeof trzyma>[0] | null, obciazenia: Obc[] = [ryzel(1)]): Uklad =>
  uklad({ wezly: [w('A', 0, 0, trzyma(dol)), w('B', 0, L, gora ? trzyma(gora) : undefined)], prety: [p('s', 'A', 'B')], obciazenia });
const dobry = (d: DrugiRzad) => { if (!d.ok) throw new Error(d.uwagi[0]!.tresc); return d; };
const mnoznik = (u: Uklad, elementy: number[] = []) => { const r = wyboczenie(policz(u), undefined, { elementy, postac: false }); return { dokladnie: r.mnoznik, naZajeciach: r.naZajeciach.map((q) => q.mnoznik) }; };
const PELNE = { x: true, y: true, wokolZ: true } as const;

/** Równanie tan(kL) = kL dla słupa utwierdzonego i przegubowego. */
const TAN = 4.493409457909064;

describe('siła krytyczna', () => {
  it.each([
    ['przegub i przegub', { x: true, y: true }, { x: true }, 1],
    ['utwierdzenie i wolny koniec', PELNE, null, 0.25],
    ['utwierdzenie i przegub', PELNE, { x: true }, (TAN / Math.PI) ** 2],
    ['utwierdzenie z obu stron, węzły się nie ruszają', PELNE, { x: true, wokolZ: true }, 4],
    ['utwierdzenie i przesuwna głowica', PELNE, { wokolZ: true }, 1],
  ] as const)('słup Eulera: %s', (_, dol, gora, ile) => {
    expect(mnoznik(slup(dol, gora)).dokladnie! / EULER).toBeCloseTo(ile, 9);
  });

  it('jeden element na pręt daje 12 zamiast π², a przy podziale zbiega do dokładnego', () => {
    const { dokladnie, naZajeciach } = mnoznik(slup({ x: true, y: true }, { x: true }), [1, 2, 4, 8]);
    expect((naZajeciach[0]! * L ** 2) / EI).toBeCloseTo(12, 6);
    const bledy = naZajeciach.map((v) => v! / dokladnie! - 1);
    bledy.slice(1).forEach((b, i) => { expect(b).toBeGreaterThan(0); expect(b).toBeLessThan(bledy[i]! / 10); });
    // Utwierdzony z obu stron słup nie ma ani jednego ruchomego węzła, więc jeden element nie widzi wyboczenia.
    expect(mnoznik(slup(PELNE, { x: true, wokolZ: true }), [1]).naZajeciach).toEqual([null]);
  });

  it('słup obciążony samym ciężarem: q·L³/EI = 7,837', () => {
    const u = uklad({ wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 0, L)], prety: [p('s', 'A', 'B')], obciazenia: [{ rodzaj: 'liniowe', prety: ['s'], x1: 0, x2: L, q1: 1, q2: 1 }] });
    expect((mnoznik(u).dokladnie! * L ** 3) / EI).toBeCloseTo(7.8373, 3);
  });

  it('zadanie 13 z research/22b, rama z zastrzałem: 158,494 na zajęciach, 119,2 dokładnie', () => {
    // https://przemyslaw.litewka.pracownik.put.poznan.pl/projekty/proj188.pdf
    const stal = (id: string, A: number, I: number) => ({ id, rodzaj: 'wlasny' as const, A, I });
    const wynik = policz(uklad({
      wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 5, 4), w('C', 0, 4, UTWIERDZENIE), w('D', 9, 4), w('E', 9, 0, UTWIERDZENIE)],
      prety: [p('1', 'A', 'B', { koniecDo: HAK, przekroj: 'I240', material: 's' }), p('2', 'C', 'B', { przekroj: 'I260', material: 's' }), p('3', 'B', 'D', { przekroj: 'I260', material: 's' }), p('4', 'D', 'E', { przekroj: 'I240', material: 's' })],
      obciazenia: [{ rodzaj: 'liniowe', prety: ['3'], x1: 0, x2: 4, q1: 2, q2: 2 }, { rodzaj: 'silaWezla', wezel: 'D', P: 60 }, { rodzaj: 'silaWezla', wezel: 'D', P: 80, pochylenie: -90 }],
      reszta: { materialy: [{ id: 's', rodzaj: 'wlasny', E: 205_000 }], przekroje: [stal('I240', 46.1, 4250), stal('I260', 53.4, 5740)] },
    }));
    const r = wyboczenie(wynik, undefined, { elementy: [1, 2, 8] });
    [-9.652, -72.006, -79.571, -63.068].forEach((N, i) => expect(r.N[i]).toBeCloseTo(N, 2));
    expect(r.naZajeciach[0]!.mnoznik).toBeCloseTo(158.494, 2);
    expect(r.naZajeciach[1]!.mnoznik).toBeCloseTo(121.1, 1);
    expect(r.naZajeciach[2]!.mnoznik).toBeCloseTo(119.2, 1);
    expect(r.mnoznik).toBeCloseTo(119.166, 2);
    const kroki = rozdzialSilyKrytycznej(wynik, r).czesci.flatMap((c) => c.kroki);
    expect(kroki.at(-1)!.wynik).toBe(r.mnoznik);
    expect(kroki.every((k) => !Number.isNaN(k.wynik))).toBe(true);
  });

  it('gdy nic nie jest ściskane, układ się nie wyboczy', () => {
    const r = wyboczenie(policz(slup(PELNE, null, [ryzel(-10)])));
    expect(r).toMatchObject({ mnoznik: null, postac: null });
  });

  it('pręt rozciągany w poprzek trzyma słup jak cięciwa', () => {
    // Oba układy różnią się tylko tym, czy cięgno jest naciągnięte.
    const zCiegnem = (naciag: number) => uklad({
      wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 0, L), w('C', 0, L + 2, trzyma({ x: true }))], prety: [p('s', 'A', 'B'), p('c', 'B', 'C', { praca: 'osiowa' })],
      obciazenia: [ryzel(1 + naciag), { rodzaj: 'silaWezla', wezel: 'C', P: -naciag }],
    });
    expect(mnoznik(zCiegnem(1)).dokladnie!).toBeGreaterThan(1.05 * mnoznik(zCiegnem(0)).dokladnie!);
  });

  it('postać wyboczenia słupa przegubowego to sinus, a wspornika ćwiartka cosinusa', () => {
    const przegubowy = wyboczenie(policz(slup({ x: true, y: true }, { x: true }))).postac!;
    const s = skrajne(przegubowy.wynik, przegubowy.stan, 0, 'w');
    expect(Math.max(Math.abs(s.min.wartosc), Math.abs(s.max.wartosc))).toBeCloseTo(1, 4);
    const najdalej = Math.abs(s.max.wartosc) > Math.abs(s.min.wartosc) ? s.max : s.min;
    expect(najdalej.x).toBeCloseTo(L / 2, 3);
    const wspornik = wyboczenie(policz(slup(PELNE, null))).postac!;
    // Obrót głowicy względem jej przesunięcia: π/(2L).
    expect(Math.abs(wspornik.stan.ruch[6 + 5]! / wspornik.stan.ruch[6]!)).toBeCloseTo(Math.PI / (2 * L), 6);
    // Między utwierdzeniami węzły stoją, a pręt i tak ma swoją postać.
    const obustronnie = wyboczenie(policz(slup(PELNE, { x: true, wokolZ: true }))).postac!;
    const o = skrajne(obustronnie.wynik, obustronnie.stan, 0, 'w');
    expect(Math.max(Math.abs(o.min.wartosc), Math.abs(o.max.wartosc))).toBeCloseTo(1, 4);
  });

  it('ta sama rama ustawiona w głąb ma tę samą siłę krytyczną', () => {
    const rama = zbudujGotowy('ramaPortalowa');
    const bok = zUklad.parse({ ...rama, ruchy: ['y', 'z', 'wokolX'], wezly: rama.wezly.map((q) => ({ ...q, x: 0, z: q.x })), prety: rama.prety.map((q) => (q.id.startsWith('Słup') ? { ...q, obrot: 90 } : q)), obciazenia: rama.obciazenia.map((o) => ('pochylenie' in o ? { ...o, pochylenie: 0, kat: 90 } : o)) });
    expect(mnoznik(bok).dokladnie! / mnoznik(rama).dokladnie!).toBeCloseTo(1, 8);
  });
});

describe('pręt z siłą podłużną', () => {
  const { model } = policz(slup(PELNE, null));
  const s = model.prety[0]!;
  const granice = Float64Array.of(0, L);
  const najwieksza = (t: Float64Array) => t.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  it('bez siły jest zwykłym prętem', () => {
    const [a, b] = [macierzZSila(s, granice, new Float64Array(3), 1), macierzPreta(L, s.cechy.EA, s.cechy.GJ, s.podatnosc, s.dziala)];
    expect(najwieksza(a.map((v, i) => v - b[i]!)) / najwieksza(b)).toBeLessThan(1e-14);
  });
  it('macierz geometryczna to jego pierwsza pochodna po sile', () => {
    const e = 0.01;
    const [a, b] = [e, -e].map((v) => macierzZSila(s, granice, Float64Array.of(1, 0, 0), v)) as [Float64Array, Float64Array];
    const g = macierzGeometryczna(s, 1);
    expect(najwieksza(a.map((v, i) => (v - b[i]!) / (2 * e) - g[i]!)) / najwieksza(g)).toBeLessThan(1e-7);
  });
});

describe('drugi rząd', () => {
  it('słup przegubowy z obciążeniem równomiernym: M = q/k²·(1/cos(kL/2) - 1)', () => {
    const [P, q] = [0.6 * EULER, 3];
    const u = slup({ x: true, y: true }, { x: true }, [ryzel(P), { rodzaj: 'liniowe', prety: ['s'], x1: 0, x2: L, q1: q, q2: q, pochylenie: 90 }]);
    const wynik = policz(u);
    const d = dobry(drugiRzad(wynik));
    const k = Math.sqrt(P / EI);
    const M = (q / k ** 2) * (1 / Math.cos((k * L) / 2) - 1);
    const { min, max } = skrajne(d.wynik, d.stan, 0, 'M');
    expect(Math.max(Math.abs(min.wartosc), Math.abs(max.wartosc))).toBeCloseTo(M, 4);
    expect(powiekszenieMomentu(d, 0)).toBeCloseTo(M / ((q * L * L) / 8), 5);
    expect(d.krytyczny).toBeCloseTo(1 / 0.6, 8);
  });
  it('wspornik z siłą na głowicy: δ = H·(tan(kL)/k - L)/P', () => {
    const [P, H] = [0.15 * EULER, 2];
    const d = dobry(drugiRzad(policz(slup(PELNE, null, [ryzel(P), { rodzaj: 'silaWezla', wezel: 'B', P: H, pochylenie: 90 }]))));
    const k = Math.sqrt(P / EI);
    expect(d.stan.ruch[6]).toBeCloseTo((H * (Math.tan(k * L) / k - L)) / P, 6);
    expect(Math.abs(d.stan.reakcje[5]!)).toBeCloseTo((H * Math.tan(k * L)) / k, 5);
  });
  it('bez sił podłużnych nic nie zmienia, a przy małych jest blisko pierwszego rzędu', () => {
    const d = dobry(drugiRzad(policz(slup(PELNE, null, [{ rodzaj: 'silaWezla', wezel: 'B', P: 5, pochylenie: 90 }]))));
    d.stan.ruch.forEach((v, i) => expect(v).toBeCloseTo(d.pierwszy.ruch[i]!, 10));
  });
  it('reakcje równoważą obciążenia, a moment u podstawy zawiera siłę na przesunięciu', () => {
    const wynik = policzUklad(zbudujGotowy('ramaPortalowa', { snieg: 400, wiatr: 10 }));
    if (!wynik.ok) throw new Error();
    const [a, b] = [drugiRzad(wynik), wynik].map((q) => ('stan' in q ? q.stan.reakcje : wynik.stany.reduce((s, t) => s.map((v, i) => v + t.reakcje[i]!), new Float64Array(6 * wynik.model.wezly.length))));
    for (const k of [0, 1]) {
      const suma = (r: Float64Array) => r.reduce((s, v, i) => (i % 6 === k ? s + v : s), 0);
      expect(suma(a!)).toBeCloseTo(suma(b!), 4);
    }
  });
  it('układ za mnożnikiem krytycznym oddaje powód zamiast liczb, a kroki są do pokazania', () => {
    const wynik = policz(slup(PELNE, null, [ryzel(1.2 * EULER)]));
    const d = drugiRzad(wynik);
    expect(d).toMatchObject({ ok: false, uwagi: [{ poziom: 'blad' }] });
    expect(d.krytyczny).toBeLessThan(1);
    expect(rozdzialDrugiegoRzedu(wynik, d).uwaga).toContain('wyboczy');
    const dobre = policz(zbudujGotowy('ramaPortalowa'));
    const r = dobry(drugiRzad(dobre));
    expect(r.kroki.at(-1)!.zmiana).toBeLessThan(1e-8);
    expect(rozdzialDrugiegoRzedu(dobre, r).czesci).toHaveLength(r.kroki.length);
  });
});

describe('przechył ramy, 5.2', () => {
  it('α_h i α_m', () => {
    const { model } = policz(zbudujGotowy('ramaWielopietrowa', { przesla: 3, pietra: 2, wysokosc: 3 }));
    const q = przechylRamy(model)!;
    expect(q).toMatchObject({ H: 6, m: 4 });
    expect(q.alfaH).toBeCloseTo(2 / Math.sqrt(6), 10);
    expect(q.alfaM).toBeCloseTo(Math.sqrt(0.5 * 1.25), 10);
    expect(q.theta).toBeCloseTo((1 / 200) * q.alfaH * q.alfaM, 12);
  });
});
