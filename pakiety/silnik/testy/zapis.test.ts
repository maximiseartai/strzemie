import { describe, expect, it } from 'vitest';
import { cyframiZKropka, doArkusza, doCyfr, doMiejsc, miejscaDlaCyfr, pl, plKrotko, tex, texKrotko, zapis, zapisKrotko, zKropka } from '../src/zapis.ts';

const MINUS = '\u2212';

const ODSTEP = '\u202f';

describe('zapis liczb', () => {
  const ZAPISY = { tex, texKrotko, pl, plKrotko, zapis, zapisKrotko, zKropka } as const;

  it.each(Object.entries(ZAPISY))('%s: liczba, która zaokrągla się do zera, nie ma minusa', (_nazwa, zapisz) => {
    expect([-0, -1e-12, -0.0004].map((v) => zapisz(v, 2)).join(' ')).not.toMatch(/[-\u2212]/);
  });

  it('zero z ustaloną liczbą cyfr też nie ma minusa', () => {
    expect([cyframiZKropka(-0, 3), cyframiZKropka(-0.5, 3)]).toEqual(['0.00', '-0.500']);
  });

  it('każda para liczba i minus liczba różni się tylko minusem', () => {
    for (let ziarno = 1; ziarno <= 400; ziarno++) {
      const v = ((ziarno * 7919) % 100_003) / 10 ** (ziarno % 7);
      const dodatnia = zapis(v, ziarno % 4);
      const zero = /^[0,]+$/.test(dodatnia);

      expect(zapis(-v, ziarno % 4)).toBe(zero ? dodatnia : `${MINUS}${dodatnia}`);
    }
  });

  it('zaokrągla liczbę, którą widać, tak samo na ekranie, w zdaniu i we wzorze', () => {
    expect([zapis(2.925, 2), pl(2.925, 2), tex(2.925, 2)]).toEqual(['2,93', '2,93', '2{,}93']);
    expect([zapis(-1.005, 2), pl(-1.005, 2), tex(-1.005, 2)]).toEqual([`${MINUS}1,01`, `${MINUS}1,01`, '-1{,}01']);
  });

  it('tysiące mają odstęp, a krótki zapis nie ma zer na końcu', () => {
    expect([zapis(1234.5, 1), zapis(-1_234_567, 0), zapis(999.95, 1), zapis(Number.NaN, 1)]).toEqual([`1${ODSTEP}234,5`, `${MINUS}1${ODSTEP}234${ODSTEP}567`, `1${ODSTEP}000,0`, '–']);
    expect([plKrotko(4), plKrotko(62.5), plKrotko(100, 0), texKrotko(0.1 + 0.2), zapisKrotko(12_000)]).toEqual(['4', '62,5', '100', '0{,}3', `12${ODSTEP}000`]);
  });

  it('do arkusza i do dalszego liczenia idzie liczba, a nie jej zapis', () => {
    expect([doArkusza(-1234.5), doArkusza(-1234.5, '.'), doArkusza(-0)]).toEqual(['-1234,5', '-1234.5', '0']);
    expect([doMiejsc(1.23456, 2), Object.is(doMiejsc(-0.001, 2), 0), doCyfr(123_456, 3), Object.is(doCyfr(-0, 3), 0)]).toEqual([1.23, true, 123_000, true]);
  });

  it('tyle miejsc po przecinku, ile cyfr znaczących, także gdy zaokrąglenie przenosi rząd', () => {
    expect([miejscaDlaCyfr(9.99999, 4, 6), miejscaDlaCyfr(0.0123, 4, 9), miejscaDlaCyfr(0.0123, 4, 3), miejscaDlaCyfr(54_321, 4, 3), miejscaDlaCyfr(0, 4, 3)]).toEqual([2, 5, 3, 0, 0]);
  });
});
