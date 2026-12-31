import { describe, expect, it } from 'vitest';

import { rozrywanie, szerokoscKrzyzulca, wytrzymaloscKrzyzulca, wytrzymaloscWezla } from '../src/index.ts';

const ECP_6_8 = { fck: 25, fcd: 25 / 1.5 };

describe('węzeł i krzyżulec, wspólne dla belki, płyty i ściany', () => {
  it.each([['CCC', 15], ['CCT', 12.75], ['CTT', 11.25]] as const)('węzeł %s z ECP 6.8 wytrzymuje %d MPa, 6.5.4(4)', (rodzaj, MPa) => {
    expect(wytrzymaloscWezla(rodzaj, ECP_6_8)).toBeCloseTo(MPa, 9);
  });

  it('krzyżulec bez rozciągania w poprzek ma f_cd, 6.5.2(1), a z rysami wzdłuż 0,6·ν′·f_cd, 6.5.2(2)', () => {
    expect(wytrzymaloscKrzyzulca(ECP_6_8, 'nierozciagany')).toBeCloseTo(16.667, 3);
    expect(wytrzymaloscKrzyzulca(ECP_6_8, 'rozciagany')).toBeCloseTo(9, 9);
  });

  it('krzyżulec z ECP 6.8 wchodzi w węzeł pasmem 531,6 mm, rys. 6.27', () => {
    const [sin, cos] = [2, 1.3].map((bok) => bok / Math.hypot(2, 1.3));
    expect(szerokoscKrzyzulca({ docisk: 400, wysokosc: 360 }, { sin: sin ?? 0, cos: cos ?? 0 })).toBeCloseTo(531.6, 1);
  });

  it('siła rozrywająca w wąskim polu to F·(b − a)/4b, 6.5.3(3) (6.58), a w szerokim F·(1 − 0,7·a/h)/4, (6.59)', () => {
    expect(rozrywanie(1000, { przyWezle: 200, miejsce: 400, dlugosc: 2000 })).toBeCloseTo(125, 9);
    expect(rozrywanie(1000, { przyWezle: 200, miejsce: 3000, dlugosc: 2000 })).toBeCloseTo(215, 9);
    expect(rozrywanie(1000, { przyWezle: 200, miejsce: 200, dlugosc: 2000 })).toBe(0);
  });
});
