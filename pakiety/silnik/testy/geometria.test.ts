import { describe, expect, it } from 'vitest';
import { geometriaPrzekroju, nowyProjekt, rozmiescPrety, zbudujModel, zProjekt } from '../src/index.ts';

describe('geometria przekroju', () => {
  it('liczy pole, środek ciężkości i moment bezwładności przekroju teowego', () => {
    // Ręcznie: środnik 300x400, półka 1000x100 u góry. A = 220000, yc = (120000*200 + 100000*450)/220000 = 313,636
    const g = geometriaPrzekroju({ ksztalt: 'teowy', bw: 300, h: 500, bf: 1000, hf: 100, polka: 'gora' });
    expect(g.A).toBe(220_000);
    expect(g.yc).toBeCloseTo(313.636, 3);
    // 300*400^3/12 + 120000*113,636^2 + 1000*100^3/12 + 100000*136,364^2
    expect(g.I / 1e9).toBeCloseTo(5.0924, 3);
  });
});

describe('rozmieszczenie prętów', () => {
  it('kładzie dolną warstwę na otulinie i strzemieniu, skrajne pręty w narożach', () => {
    const [dol] = rozmiescPrety(nowyProjekt());
    // y = 25 + 8 + 10 = 43, z = ±(150 - 33 - 10) = ±107
    expect(dol!.map((p) => p.y)).toEqual([43, 43, 43, 43]);
    expect(dol!.map((p) => Math.round(p.z * 100) / 100)).toEqual([-107, -35.67, 35.67, 107]);
  });

  it('daje osobne miejsca prętom zachodzącym na siebie wzdłuż belki', () => {
    const p = nowyProjekt();
    p.zbrojenie.prety = [
      { id: 'a', polozenie: 'dol', warstwa: 1, liczba: 2, srednica: 20, odX: 0, doX: 6 },
      { id: 'b', polozenie: 'dol', warstwa: 1, liczba: 2, srednica: 20, odX: 1, doX: 5 },
    ];
    const z = rozmiescPrety(p).map((g) => g.map((x) => Math.round(x.z)));
    expect(z).toEqual([[-107, 107], [-36, 36]]);
  });

  it('pozwala rozłącznym prętom nad podporami zająć te same miejsca', () => {
    const p = nowyProjekt();
    p.zbrojenie.prety = [
      { id: 'a', polozenie: 'gora', warstwa: 1, liczba: 2, srednica: 16, odX: 0, doX: 2 },
      { id: 'b', polozenie: 'gora', warstwa: 1, liczba: 2, srednica: 16, odX: 4, doX: 6 },
    ];
    const [a, b] = rozmiescPrety(p);
    expect(b!.map((x) => x.z)).toEqual(a!.map((x) => x.z));
  });
});

describe('model obliczeniowy', () => {
  it('podwaja stacje w miejscu siły skupionej i przypisuje strony do właściwych sekcji', () => {
    const p = nowyProjekt();
    p.obciazenia.push({ id: 'P', nazwa: 'Siła', dzialanie: 'A', rodzaj: 'sila', x: 2, P: 50, mimosrod: 0 });
    const m = zbudujModel(p);
    const wMiejscu = (v: number) => [...m.x].flatMap((x, i) => (x === v ? [i] : []));
    expect(wMiejscu(2)).toHaveLength(2);
    const [lewa, prawa] = wMiejscu(1.5);
    expect(m.sekcje[m.sekcjaStacji[lewa!]!]!.strzemiona!.rozstaw).toBe(150);
    expect(m.sekcje[m.sekcjaStacji[prawa!]!]!.strzemiona!.rozstaw).toBe(300);
    expect(m.x[0]).toBe(0);
    expect(m.x[m.x.length - 1]).toBe(6);
  });

  it('domyślny projekt przechodzi przez własny schemat', () => {
    expect(zProjekt.parse(nowyProjekt())).toEqual(nowyProjekt());
  });
});
