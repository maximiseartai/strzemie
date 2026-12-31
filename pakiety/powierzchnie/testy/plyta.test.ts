/** Płyta wobec tablic i rozwiązań zamkniętych. Losowe płyty wobec innego programu: `weryfikacja/powierzchnie`. */
import { describe, expect, it } from 'vitest';
import { policz, przecietaPlyta, stanPlyty, wPunkciePlyty, zaleznoscOdSiatki, type Plyta, type PoliczonaPlyta, type StanPlyty } from '../src/index.ts';
import { okno, plyta, prostokat, rzad } from './pomoc.ts';

const Q = 10;

const KRAWEDZIE = ['dol', 'prawa', 'gora', 'lewa'] as const;

const naKrawedziach = (obrot: 'wolny' | 'zablokowany', v: { tylkoDociska?: true } = {}): Plyta['podpory'] => KRAWEDZIE.map((krawedz) => ({ id: krawedz, rodzaj: 'krawedz', krawedz, ugiecie: 'zablokowany', obrot, ...v }));

type Podpora = Plyta['podpory'][number];

type Koniec = readonly [x: number, y: number];

const liniaPodparcia = (id: string, [ax, ay]: Koniec, [bx, by]: Koniec, ugiecie: Podpora['ugiecie'] = 'zablokowany'): Podpora => ({ id, rodzaj: 'linia', a: { x: ax, y: ay }, b: { x: bx, y: by }, ugiecie });

const podatnaPoX5 = (id: string, od: number, dokad: number): Podpora => liniaPodparcia(id, [5, od], [5, dokad], { sztywnosc: 5000 });

interface Uklad { a?: number; b?: number; ni?: number; podpory?: Plyta['podpory']; gestosc?: number; reszta?: Partial<Plyta> }

function licz({ a = 6, b = 6, ni = 0, podpory = naKrawedziach('wolny'), gestosc = 1, reszta = {} }: Uklad): { w: PoliczonaPlyta; s: StanPlyty; M: (x: number, y: number) => [number, number, number]; ugiecie: (x: number, y: number) => number } {
  const p = plyta({ obrys: prostokat(a, b), podpory, materialy: { beton: 'C30/37', stal: 'B500SP', ciezar: 25, poisson: ni }, obciazenia: [{ id: 'q', rodzaj: 'powierzchniowe', przypadek: 'P', q: Q }], ...reszta });
  const w = policz(p, { gestosc });

  if (!w.ok) throw new Error(w.uwagi[0]!.tresc);
  const s = stanPlyty(w, [1]);
  const wP = (x: number, y: number) => wPunkciePlyty(w, s, { x, y })!;

  // Momenty w q·a², ugięcie w q·a⁴/D.
  return { w, s, M: (x, y) => {
    const v = wP(x, y);

    return [v.Mx, v.My, v.Mxy].map((m) => m / (Q * a * a)) as [number, number, number];
  }, ugiecie: (x, y) => (wP(x, y).ugiecie * w.sztywnosc.D) / (1000 * Q * a ** 4) };
}

const R = (s: StanPlyty, id: string) => s.reakcje.find((r) => r.idPodpory === id)!;

describe('płyta podparta przegubowo na obwodzie', () => {
  it('kwadrat, ν = 0: momenty Naviera 0,0368 i ugięcie 0,00406', () => {
    const { M, ugiecie } = licz({});
    const [Mx, My] = M(3, 3);
    expect(Mx).toBeCloseTo(0.0368, 3);
    expect(My).toBeCloseTo(0.0368, 3);
    expect(ugiecie(3, 3) / 0.0040624).toBeCloseTo(1, 2);
  });

  it('boki 1 : 1,5, ν = 0: 0,0728 i 0,0280', () => {
    const { M } = licz({ b: 9 });
    const [Mx, My] = M(3, 4.5);
    expect(Math.abs(Mx - 0.0728)).toBeLessThan(0.0008);
    expect(Math.abs(My - 0.028)).toBeLessThan(0.0008);
  });

  it('ν = 0,3: naroża chcą się unieść siłą 0,065·q·a², a w środku krawędzi nacisk to 0,42·q·a (Timoszenko, tablica 8)', () => {
    const { s } = licz({ ni: 0.3 });
    expect(s.naroza).toHaveLength(4);

    for (const n of s.naroza) expect(n.R / (Q * 36)).toBeCloseTo(-0.065, 2);
    const { s: gdzie, q } = R(s, 'dol').rozklad!;
    const srodek = gdzie.reduce((naj, v, i) => (Math.abs(v - 3) < Math.abs(gdzie[naj]! - 3) ? i : naj), 0);
    expect(q[srodek]! / (Q * 6)).toBeCloseTo(0.42, 1);
    expect(s.niedokladnosc).toBeLessThan(1e-9);
  });

  it('ugięcie zbiega z rzędem 2', () => {
    const blad = (gestosc: number) => Math.abs(licz({ gestosc }).ugiecie(3, 3) / 0.00406235 - 1);
    expect(rzad(blad(0.5), blad(1))).toBeGreaterThan(1.6);
  });

  it('gruba płyta ugina się więcej o M/S, a momenty zostają te same', () => {
    const { w, s, M } = licz({ ni: 0.3, reszta: { grubosc: 600, scinanie: true } });
    const cienka = licz({ ni: 0.3, reszta: { grubosc: 600 } });
    expect(M(3, 3)[0]).toBeCloseTo(cienka.M(3, 3)[0], 3);
    // Suma momentów Marcusa (M_x + M_y)/(1 + ν) podzielona przez sztywność na ścinanie to dodatkowe ugięcie.
    const marcus = (2 * 0.0479 * Q * 36) / 1.3 / w.sztywnosc.S!;
    const dodatkowe = (wPunkciePlyty(w, s, { x: 3, y: 3 })!.ugiecie - wPunkciePlyty(cienka.w, cienka.s, { x: 3, y: 3 })!.ugiecie) / 1000;
    expect(dodatkowe / marcus).toBeCloseTo(1, 1);
    expect(s.naroza[0]!.R / (Q * 36)).toBeCloseTo(-0.065, 1);
  });

  it('płyta, która tylko leży, unosi naroża i ugina się więcej', () => {
    const { s, ugiecie, w } = licz({ ni: 0.3, podpory: naKrawedziach('wolny', { tylkoDociska: true }) });
    expect(s.ustalone).toBe(true);
    expect(s.uniesione.length).toBeGreaterThan(10);
    expect(ugiecie(3, 3)).toBeGreaterThan(1.05 * 0.00406);
    const naroze = w.siatka.x.findIndex((x, i) => x === 0 && w.siatka.y[i] === 0);
    expect(s.ruch[3 * naroze]!).toBeLessThan(0);

    for (const r of s.reakcje) for (const q of r.rozklad!.q) expect(q).toBeGreaterThan(-1e-3);
    expect(s.reakcje.reduce((a, r) => a + r.R, 0) + s.naroza.reduce((a, n) => a + n.R, 0)).toBeCloseTo(Q * 36, 6);
  });
});

describe('inne podparcie', () => {
  it('utwierdzona na obwodzie, ν = 0,3: 0,0231 w środku i −0,0513 na krawędzi (Timoszenko, tablica 35)', () => {
    const { M, ugiecie } = licz({ ni: 0.3, podpory: naKrawedziach('zablokowany') });
    expect(M(3, 3)[0]).toBeCloseTo(0.0231, 3);
    expect(M(3, 1e-6)[1] / -0.0513).toBeCloseTo(1, 1);
    expect(ugiecie(3, 3) / 0.00126).toBeCloseTo(1, 1);
  });

  it('łatka i pasmo: płyta na dwóch krawędziach przy ν = 0 pracuje jak belka', () => {
    const podpory = naKrawedziach('wolny').filter((v) => v.id === 'lewa' || v.id === 'prawa');
    const { w, s, M } = licz({ podpory });

    for (const y of [0.5, 3, 5.5]) expect(M(3, y)[0]).toBeCloseTo(0.125, 3);
    expect(R(s, 'lewa').R + s.naroza.filter((n) => n.podpory[0] === 'lewa').reduce((a, n) => a + n.R, 0)).toBeCloseTo((Q * 36) / 2, 6);
    // Całe pasmo przecięte w środku: q·a²/8 na metr, razy 6 m.
    expect(przecietaPlyta(w, s, { x: 3, y: 0 }, { x: 3, y: 6 }).M / ((Q * 36 * 6) / 8)).toBeCloseTo(1, 2);
  });

  it('ściana pod środkiem: moment jak nad środkową podporą belki, q·l²/8', () => {
    const podpory: Plyta['podpory'] = [...naKrawedziach('wolny').filter((v) => v.id === 'lewa' || v.id === 'prawa'), { id: 'W', rodzaj: 'linia', a: { x: 5, y: 0 }, b: { x: 5, y: 4 }, ugiecie: 'zablokowany' }];
    const { w, s } = licz({ a: 10, b: 4, podpory });
    expect(wPunkciePlyty(w, s, { x: 5, y: 2 })!.Mx / ((-Q * 25) / 8)).toBeCloseTo(1, 1);
    expect(R(s, 'W').R / (1.25 * Q * 5 * 4)).toBeCloseTo(1, 1);
  });

  it('cztery słupy w narożach niosą po jednej czwartej', () => {
    const podpory: Plyta['podpory'] = [[0.3, 0.3], [5.7, 0.3], [5.7, 5.7], [0.3, 5.7]].map(([x, y], i) => ({ id: `S${i}`, rodzaj: 'slup', x: x!, y: y!, a: 300, b: 300, ugiecie: 'zablokowany' }));

    for (const r of licz({ podpory }).s.reakcje) expect(r.R).toBeCloseTo((Q * 36) / 4, 3);
  });

  it.each([
    ['dokładnie na krawędzi', 0], ['pół milimetra w głąb', 0.0005], ['pół milimetra za krawędzią', -0.0005],
  ])('linia podparcia %s działa tak jak podparta krawędź', (_, wGlab) => {
    const [A, B] = [6, 4];
    const e = wGlab;

    const linie = [
      liniaPodparcia('dol', [0, e], [A, e]), liniaPodparcia('prawa', [A - e, 0], [A - e, B]),
      liniaPodparcia('gora', [A, B - e], [0, B - e]), liniaPodparcia('lewa', [e, B], [e, 0]),
    ];

    const [zLinii, zKrawedzi] = [linie, naKrawedziach('wolny')].map((podpory) => licz({ a: A, b: B, ni: 0.2, podpory }));
    expect(zLinii!.w.uwagi).toEqual([]);
    expect(zLinii!.ugiecie(3, 2) / zKrawedzi!.ugiecie(3, 2)).toBeCloseTo(1, 4);

    for (const id of KRAWEDZIE) expect(R(zLinii!.s, id).R / R(zKrawedzi!.s, id).R, id).toBeCloseTo(1, 3);
  });

  it('dwie linie na tym samym odcinku i linia dłuższa niż krawędź niosą razem tyle co jedna', () => {
    const boki = naKrawedziach('wolny').filter((v) => v.id === 'lewa' || v.id === 'prawa');
    const [jedna, dwie] = [[podatnaPoX5('W', 0, 4)], [podatnaPoX5('W', -1, 2.5), podatnaPoX5('V', 2.5, 5)]].map((linie) => licz({ a: 10, b: 4, podpory: [...boki, ...linie] }));
    expect((R(dwie!.s, 'W').R + R(dwie!.s, 'V').R) / R(jedna!.s, 'W').R).toBeCloseTo(1, 4);
    const naSobie = licz({ a: 10, b: 4, podpory: [...boki, podatnaPoX5('W', 0, 4), podatnaPoX5('V', 1, 3)] });
    expect(R(naSobie.s, 'V').R).toBeGreaterThan(1);
    expect(R(naSobie.s, 'V').R + R(naSobie.s, 'W').R).toBeGreaterThan(R(jedna!.s, 'W').R);
  });

  it('jedna podpora to za mało', () => {
    const w = policz(plyta({ obrys: prostokat(6, 6), podpory: naKrawedziach('wolny').slice(0, 1), obciazenia: [] }));
    expect(w.ok).toBe(false);
    expect(w.uwagi[0]!.tresc).toContain('przechylić');
  });
});

describe('obciążenia płyty', () => {
  const zObciazeniem = (o: Plyta['obciazenia'][number]) => {
    const w = policz(plyta({ obrys: prostokat(6, 6), otwory: [okno(2, 2, 2, 2)], podpory: naKrawedziach('wolny'), obciazenia: [o] }));

    if (!w.ok) throw new Error();
    const s = stanPlyty(w, [1]);

    return { uwagi: w.uwagi.map((u) => u.tresc), R: s.reakcje.reduce((a, r) => a + r.R, 0) + s.naroza.reduce((a, n) => a + n.R, 0) };
  };

  it('ścianka działowa i pole wielokątne przechodzą na podpory w całości', () => {
    expect(zObciazeniem({ id: 'l', rodzaj: 'liniowe', przypadek: 'P', a: { x: 0.5, y: 1 }, b: { x: 5, y: 1.5 }, q: 8 }).R).toBeCloseTo(8 * Math.hypot(4.5, 0.5), 6);
    const { R: pole, uwagi } = zObciazeniem({ id: 'p', rodzaj: 'powierzchniowe', przypadek: 'P', q: 5, obszar: [{ x: 0.3, y: 0.2 }, { x: 5.5, y: 0.4 }, { x: 4, y: 1.7 }] });
    expect(pole).toBeCloseTo((5 * Math.abs(5.2 * 1.5 - 3.7 * 0.2)) / 2, 6);
    expect(uwagi).toEqual([]);
  });

  it('siła w otworze nie działa, a ścianka nad otworem działa tylko na płycie, i program to mówi', () => {
    const wOtworze = zObciazeniem({ id: 'F', rodzaj: 'sila', przypadek: 'P', x: 3, y: 3, P: 50 });
    expect(wOtworze.R).toBeCloseTo(0, 9);
    expect(wOtworze.uwagi.join()).toContain('poza płytą');
    const nad = zObciazeniem({ id: 'l', rodzaj: 'liniowe', przypadek: 'P', a: { x: 0, y: 3 }, b: { x: 6, y: 3 }, q: 10 });
    expect(nad.R).toBeCloseTo(40, 0);
    expect(nad.uwagi.join()).toContain('67%');
  });
});

describe('szczyt pod siłą', () => {
  const zSila = (slad?: { a: number; b: number }) => plyta({ obrys: prostokat(6, 6), podpory: naKrawedziach('wolny'), obciazenia: [{ id: 'F', rodzaj: 'sila', przypadek: 'P', x: 3, y: 3, P: 100, ...(slad ? { slad } : {}) }] });

  it('siła w punkcie daje moment, który rośnie z każdym zagęszczeniem, a na śladzie zostaje', () => {
    const punktowa = zaleznoscOdSiatki(zSila(), [1], { x: 3, y: 3 })!.map((v) => v.wartosc) as [number, number, number];
    const naSladzie = zaleznoscOdSiatki(zSila({ a: 400, b: 400 }), [1], { x: 3, y: 3 })!.map((v) => v.wartosc) as [number, number, number];
    // Każde podwojenie gęstości dodaje P(1 + ν)·ln 2/4π, tyle samo za każdym razem.
    const krok = (100 * 1.2 * Math.LN2) / (4 * Math.PI);
    expect((punktowa[1] - punktowa[0]) / krok).toBeCloseTo(1, 0);
    expect((punktowa[2] - punktowa[1]) / krok).toBeCloseTo(1, 0);
    expect(Math.abs(naSladzie[2] / naSladzie[1] - 1)).toBeLessThan(0.01);
  });
});
