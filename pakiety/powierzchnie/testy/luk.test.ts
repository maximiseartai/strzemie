import { describe, expect, it } from 'vitest';
import { lukiKsztaltu, momentWSrodkuKola, policz, stanPlyty, wPunkciePlyty, zPowierzchnia, type Naroze, type Plyta, type StanPlyty } from '../src/index.ts';
import { plyta, prostokat, rzad } from './pomoc.ts';

const [PROMIEN, Q, NI] = [5, 10, 0.3];

type Podpory = Plyta['podpory'];

const wielokat = (n: number, r = PROMIEN): Naroze[] =>
  Array.from({ length: n }, (_, i) => ({ id: `K${i}`, x: r * Math.cos((2 * Math.PI * i) / n), y: r * Math.sin((2 * Math.PI * i) / n) }));

const oPoluKola = (n: number): Naroze[] => wielokat(n, PROMIEN / Math.sqrt(Math.sin((2 * Math.PI) / n) / ((2 * Math.PI) / n)));

const naKrawedziach = (obrys: readonly Naroze[], reszta: { luk?: boolean; tylkoDociska?: boolean } = {}): Podpory =>
  obrys.map((k) => ({ id: `P${k.id}`, rodzaj: 'krawedz', krawedz: k.id, ugiecie: 'zablokowany', obrot: 'wolny', ...reszta }));

const ROWNOMIERNE: Plyta['obciazenia'] = [{ id: 'q', rodzaj: 'powierzchniowe', przypadek: 'P', q: Q }];

function dokument(obrys: Naroze[], podpory: Podpory, obciazenia = ROWNOMIERNE): Plyta {
  return plyta({ obrys, podpory, obciazenia, materialy: { beton: 'C30/37', stal: 'B500SP', ciezar: 25, poisson: NI } });
}

interface Srodek {
  M: number;
  wD: number;
  stan: StanPlyty;
}

function srodek(p: Plyta): Srodek {
  const w = policz(p);

  if (!w.ok || w.praca !== 'plyta') throw new Error('Płyta się nie policzyła.');

  const stan = stanPlyty(w, [1]);
  const v = wPunkciePlyty(w, stan, { x: 0.01, y: 0.01 })!;

  return { M: v.Mx, wD: (v.ugiecie * w.sztywnosc.D) / 1000, stan };
}

const uwagi = (p: Plyta): string[] => policz(p).uwagi.map((u) => u.tresc);

const M_KOLA = ((3 + NI) * Q * PROMIEN ** 2) / 16;

const WD_KOLA = ((5 + NI) * Q * PROMIEN ** 4) / (64 * (1 + NI));

function blad(n: number, luk: boolean): number {
  const obrys = wielokat(n);

  return 1 - srodek(dokument(obrys, naKrawedziach(obrys, { luk }))).wD / WD_KOLA;
}

describe('brzeg płyty, który udaje łuk', () => {
  it.each([24, 48])('%i krawędzi oznaczonych jako łuk daje płytę okrągłą: (3 + ν)·q·a²/16 i (5 + ν)·q·a⁴/(64(1 + ν)D)', (n) => {
    const obrys = oPoluKola(n);
    const { M, wD, stan } = srodek(dokument(obrys, naKrawedziach(obrys, { luk: true })));

    expect(M / M_KOLA).toBeCloseTo(1, 2);
    expect(wD / WD_KOLA).toBeCloseTo(1, 2);
    expect(stan.naroza).toEqual([]);

    for (const { R } of stan.reakcje) expect(R / ((Q * Math.PI * PROMIEN ** 2) / n)).toBeCloseTo(1, 1);
  });

  it('wielokąt wpisany w koło zbiega do koła z rzędem 2, a z prostymi krawędziami oddala się od niego', () => {
    expect(rzad(blad(8, true), blad(16, true))).toBeGreaterThan(1.7);
    expect(blad(36, false)).toBeGreaterThan(blad(12, false));
    expect(blad(36, false)).toBeGreaterThan(0.6);
  });

  it('siła w środku koła ugina je o (3 + ν)·P·a²/(16π(1 + ν)D)', () => {
    const P = 100;
    const obrys = oPoluKola(24);
    const { wD } = srodek(dokument(obrys, naKrawedziach(obrys, { luk: true }), [{ id: 'P', rodzaj: 'sila', przypadek: 'P', x: 0, y: 0, P }]));

    expect(wD / (((3 + NI) * P * PROMIEN ** 2) / (16 * Math.PI * (1 + NI)))).toBeCloseTo(1, 2);
  });

  it('bez wyboru ostrzega i podaje moment koła, a po każdym z dwóch wyborów milczy', () => {
    const obrys = wielokat(24);
    const [pytanie] = uwagi(dokument(obrys, naKrawedziach(obrys)));

    expect(pytanie).toContain('koło o promieniu 5\u202fm');
    expect(pytanie).toContain('5,16\u202fkNm/m');
    expect(momentWSrodkuKola(PROMIEN, NI)).toBeCloseTo(M_KOLA / Q, 9);
    expect(uwagi(dokument(obrys, naKrawedziach(obrys, { luk: true })))).toEqual([]);
    expect(uwagi(dokument(obrys, naKrawedziach(obrys, { luk: false })))).toEqual([]);
  });

  it('półkole pyta o swój łuk, a prosta krawędź do niego nie należy', () => {
    const obrys = wielokat(24).slice(0, 13);
    const [luk] = lukiKsztaltu({ obrys, otwory: [] });

    expect(luk!.caly).toBe(false);
    expect(luk!.promien).toBeCloseTo(PROMIEN, 6);
    expect(luk!.krawedzie).toEqual(obrys.slice(0, 12).map((k) => k.id));
    expect(uwagi(dokument(obrys, naKrawedziach(obrys)))[0]).toContain('łuk o promieniu 5\u202fm');
  });

  it.each([
    ['prostokąt', prostokat(6, 4)],
    ['sześciokąt', wielokat(6)],
    ['prostokąt ze ściętymi narożami', [[1, 0], [5, 0], [6, 1], [6, 3], [5, 4], [1, 4], [0, 3], [0, 1]].map(([x, y], i) => ({ id: `K${i}`, x: x! * 2, y: y! }))],
  ])('%s to nie łuk', (_, obrys) => {
    expect(lukiKsztaltu({ obrys, otwory: [] })).toEqual([]);
  });

  it('łuk trzyma płytę w obie strony, więc dokument nie przyjmie łuku, na którym płyta tylko leży', () => {
    const obrys = wielokat(12);
    const wynik = zPowierzchnia.safeParse(dokument(obrys, naKrawedziach(obrys, { luk: true, tylkoDociska: true })));

    expect(wynik.success).toBe(false);
    expect(wynik.error?.issues[0]?.message).toContain('łuk trzyma płytę w obie strony');
  });
});
