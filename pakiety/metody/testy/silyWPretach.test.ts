/** Wzory w przedziałach i reakcje: zadania policzone na kartce i własności na losowych układach. */
import { describe, expect, it } from 'vitest';
import { policzUklad, rachunek, skrajne, type Uklad } from '@strzemie/uklady';
import { losowyUklad } from '../../uklady/testy/losowy-uklad.ts';
import { p, PRZEGUB, uklad, UTWIERDZENIE, w, WALEK } from '../../uklady/testy/pomoc.ts';
import { najwiekszaSila, reakcjePodpor, rownaniaReakcji, silyWPretach, silyWPrzekroju, sprawdzenieReakcji, wzorSily } from '../src/index.ts';

const policz = (u: Uklad) => { const r = policzUklad(u); if (!r.ok) throw new Error(r.uwagi[0]!.tresc); return rachunek(r); };

/** Portal: lewy słup z obciążeniem poziomym, rygiel z siłą, prawy słup narysowany z góry na dół. */
const rama = uklad({
  wezly: [w('A', 0, 0, PRZEGUB), w('B', 0, 4), w('C', 6, 4), w('D', 6, 0, WALEK)], prety: [p('AB', 'A', 'B'), p('BC', 'B', 'C'), p('CD', 'C', 'D')],
  obciazenia: [{ rodzaj: 'liniowe', prety: ['AB'], x1: 0, x2: 4, q1: 5, q2: 5, pochylenie: 90 }, { rodzaj: 'sila', prety: ['BC'], x: 2, P: 30 }],
});

describe('rama z obciążonym słupem i ryglem', () => {
  const r = policz(rama);
  const [ab, bc, cd] = silyWPretach(r) as [ReturnType<typeof silyWPretach>[number], ReturnType<typeof silyWPretach>[number], ReturnType<typeof silyWPretach>[number]];

  it('reakcje z trzech równań, każde daje jedną', () => {
    // H_A = −20, V_D = (20·2 + 30·2)/6, V_A = 30 − V_D.
    expect(reakcjePodpor(r).map((q) => [q.symbol, q.wartosc])).toEqual([['H_{A}', expect.closeTo(-20, 5)], ['V_{A}', expect.closeTo(40 / 3, 5)], ['V_{D}', expect.closeTo(50 / 3, 5)]]);
    const rownania = rownaniaReakcji(r)!;
    expect(rownania.map((q) => q.daje.length)).toEqual([1, 1, 1]);
    expect(rownania.map((q) => [q.suma, q.rozpisane])).toEqual([
      [String.raw`\sum M_{A}`, String.raw`-V_{D} \cdot 6 + 20 \cdot 2 + 30 \cdot 2`], [String.raw`\sum M_{D}`, String.raw`V_{A} \cdot 6 + 20 \cdot 2 - 30 \cdot 4`], [String.raw`\sum X`, 'H_{A} + 20'],
    ]);
    expect(sprawdzenieReakcji(r)).toEqual([expect.objectContaining({ wynik: 0 })]);
  });
  it('wzory takie, jak na kartce', () => {
    expect(ab.przedzialy).toHaveLength(1);
    expect([wzorSily(ab.przedzialy[0]!, 'N'), wzorSily(ab.przedzialy[0]!, 'T'), wzorSily(ab.przedzialy[0]!, 'M')]).toEqual(['-13{,}333', String.raw`20 - 5 \cdot x`, String.raw`20 \cdot x - \frac{5}{2} \cdot x^2`]);
    expect(bc.przedzialy.map((q) => [q.od, q.do])).toEqual([[0, 2], [2, 6]]);
    expect(bc.przedzialy[1]!.punkty.map((q) => q.M)).toEqual([expect.closeTo(40 + 80 / 3, 5), expect.closeTo(0, 5)]);
    // Moment największy pod siłą, tam, gdzie T zmienia znak.
    expect(bc.przedzialy[0]!.punkty.at(-1)!.ekstremum && bc.przedzialy[1]!.punkty[0]!.ekstremum).toBe(true);
    expect(najwiekszaSila([ab, bc, cd])).toMatchObject({ co: 'M', wzory: { pret: 'BC' }, punkt: { x: 2 } });
  });
  it('słup narysowany z góry liczy się od dołu, a z drugiego końca ma te same siły', () => {
    expect([cd.poczatek, cd.koniec, cd.odKonca]).toEqual(['D', 'C', true]);
    const odwrotnie = silyWPretach(r, new Set(['BC']))[1]!;
    expect([odwrotnie.poczatek, odwrotnie.przedzialy.map((q) => [q.od, q.do])]).toEqual(['C', [[0, 4], [4, 6]]]);
    for (const x of [0.5, 1.9, 2.5, 5]) for (const q of ['N', 'T', 'M'] as const) expect(silyWPrzekroju(odwrotnie, x)[q]).toBeCloseTo(silyWPrzekroju(bc, x)[q], 8);
  });
});

it('trzy przeguby: moment względem przegubu dotyczy jednej części, a dwie reakcje poziome wychodzą po kolei', () => {
  const r = policz(uklad({
    wezly: [w('A', 0, 0, PRZEGUB), w('B', 0, 3), w('C', 4, 3), w('D', 8, 3), w('E', 8, 0, PRZEGUB)],
    prety: [p('AB', 'A', 'B'), { ...p('BC', 'B', 'C'), koniecDo: { obrot: 'wolny' } }, p('CD', 'C', 'D'), p('DE', 'D', 'E')], obciazenia: [{ rodzaj: 'liniowe', prety: ['BC', 'CD'], x1: 0, x2: 6, q1: 10, q2: 10 }],
  }));
  const rownania = rownaniaReakcji(r)!;
  expect(rownania.flatMap((q) => q.daje.map((d) => d.symbol)).toSorted()).toEqual(['H_{A}', 'H_{E}', 'V_{A}', 'V_{E}']);
  // Z całego obciążenia na część z E przypada tylko 2 m, 20 kN w odległości 1 m od przegubu.
  const przegub = rownania.find((q) => q.czesc)!;
  expect(przegub.suma).toBe(String.raw`\sum M_{C}`);
  expect(przegub.rozpisane).toMatch(przegub.czesc![0] === 'E' ? /20 \\cdot 1$/ : /40 \\cdot 2$/);
});

/** Przekrój obrócony o 90° zgina się w płaszczyźnie rysunku jako `Mbok`, a zadania płaskie takich prętów nie mają. */
const bezObrotu = (u: Uklad): Uklad => ({ ...u, prety: u.prety.map((q) => ({ ...q, obrot: 0 })) });

it('ta sama równowaga i te same wartości na losowych układach', () => {
  for (let i = 0; i < 120; i++) {
    const wynik = policzUklad(bezObrotu(losowyUklad(i, { przestrzen: false, sameSily: true })));
    if (!wynik.ok) continue;
    const r = rachunek(wynik);
    for (const q of silyWPretach(r)) {
      const { min, max } = skrajne(wynik, r.stan, q.nr, 'M');
      const naj = Math.max(...q.przedzialy.flatMap((s) => s.punkty.map((t) => Math.abs(t.M))));
      expect(naj).toBeCloseTo(Math.max(Math.abs(min.wartosc), Math.abs(max.wartosc)), 5);
      expect(q.przedzialy[0]!.od).toBeCloseTo(0, 9);
      expect(q.przedzialy.at(-1)!.do).toBeCloseTo(q.L, 9);
    }
    for (const s of sprawdzenieReakcji(r)) expect(s.wynik, s.rozpisane).toBe(0);
    if (wynik.wyznaczalnosc.stopien === 0) expect(rownaniaReakcji(r)?.flatMap((q) => q.daje).length ?? reakcjePodpor(r).length).toBe(reakcjePodpor(r).length);
  }
});

it('siła, która ma być zerem, jest zerem, a nie resztką z obliczeń', () => {
  // Obciążenie pionowe na ukośnym pręcie: N przechodzi przez zero tam, gdzie moment jest największy, a w poziomie nic nie działa.
  const r = policz(uklad({ wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 0, 4), w('C', 3, 4), w('D', 8, 2), w('E', 8, 0, WALEK)], prety: [p('AB', 'A', 'B'), { ...p('BC', 'B', 'C'), koniecDo: { obrot: 'wolny' } }, p('CD', 'C', 'D'), p('DE', 'D', 'E')], obciazenia: [{ rodzaj: 'liniowe', prety: ['CD'], x1: 0, x2: Math.hypot(5, 2), q1: 12, q2: 12 }] }));
  expect(reakcjePodpor(r).find((q) => q.symbol === 'H_{A}')!.wartosc).toBe(0);
  for (const s of sprawdzenieReakcji(r)) expect(s.rozpisane).not.toMatch(/0\{,\}0000/);
  const cd = silyWPretach(r)[2]!;
  const srodek = cd.przedzialy[0]!.punkty.find((q) => q.ekstremum)!;
  expect([srodek.N, srodek.T]).toEqual([0, 0]);
  expect(silyWPrzekroju(cd, srodek.x)).toMatchObject({ N: 0, T: 0 });
});
