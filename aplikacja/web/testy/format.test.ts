import { describe, expect, it } from 'vitest';
import { stanWykorzystania, wykorzystanie, zJednostka } from '../src/format.ts';
import { utworzOsX } from '../src/os-x.ts';

describe('zapis liczb', () => {
  it('używa przecinka, prawdziwego minusa i wąskiego odstępu', () => {
    expect(zJednostka(-1234.56, 'sila')).toBe('\u22121\u202f234,6\u202fkN');
    expect(zJednostka(12345, 'wymiar')).toBe('12\u202f345\u202fmm');
  });
  it('nie pokazuje minusa przy zaokrąglonym zerze ani surowego NaN', () => {
    expect(zJednostka(-0.001, 'moment')).toBe('0,0\u202fkNm');
    expect(zJednostka(Number.NaN, 'moment')).toBe('–');
    expect(zJednostka(Number.POSITIVE_INFINITY, 'ugiecie')).toBe('–');
  });
  it('odróżnia 100,3% od 100% i ocenia wartość niezaokrągloną', () => {
    expect(wykorzystanie(1.003)).toBe('100,3%');
    expect(wykorzystanie(0.812)).toBe('81%');
    expect([0.9, 0.9001, 1, 1.0001].map(stanWykorzystania)).toEqual(['ok', 'blisko', 'blisko', 'zle']);
  });
});

describe('wspólna oś x', () => {
  it('zamienia położenie na piksele i z powrotem, a poza belką przycina', () => {
    const os = utworzOsX(6, 820);
    expect([os.doPx(0), os.doPx(6)]).toEqual([56, 804]);
    expect(os.doX(os.doPx(2.2))).toBeCloseTo(2.2, 12);
    expect([os.doX(0), os.doX(9999)]).toEqual([0, 6]);
  });
});
