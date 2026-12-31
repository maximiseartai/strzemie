import { expect, it } from 'vitest';
import { stopkaKartki } from '../src/obliczenia/norma.ts';

const ZELBET = 'PN-EN 1992-1-1:2008 z załącznikiem PL, wycofana 17.05.2024, dopuszczalna do 31.03.2028';

it('stopka kartki podaje normę materiału, każdą raz', () => {
  expect(stopkaKartki(['zelbet', 'zelbet'])).toBe(ZELBET);
  expect(stopkaKartki(['drewno'])).toBe('PN-EN 1995-1-1:2010 z załącznikiem PL');
  expect(stopkaKartki(['zelbet', 'stal', 'zelbet'])).toBe(`${ZELBET}; PN-EN 1993-1-1:2006 z załącznikiem PL, wycofana 10.10.2024, dopuszczalna do 31.03.2028`);
});
