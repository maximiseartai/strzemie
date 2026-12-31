import { expect, it } from 'vitest';

import { PUNKT_BEZ_TESTU, punktyBezTestu } from '../lint/punkty-norm.ts';

const RACHUNEK = 'pakiety/silnik/src/sgn/nowy.ts';

const TEST = 'pakiety/silnik/testy/nowy.test.ts';

const sprawdz = (rachunek: string, test: string): string[] =>
  punktyBezTestu([RACHUNEK, TEST], (plik) => (plik === RACHUNEK ? rachunek : test)).map(({ regula, linia, powod }) => `${regula} ${linia} ${powod.split('.  ')[0]}`);

it.each([
  ['punkt, którego nikt nie nazywa', "kroki.push({ punkt: '6.2.2(1)' });", "it('ścinanie', () => {});"],
  ['nazwany jest tylko cały rozdział', "kroki.push({ punkt: '6.2.2(1)' });", "it('ścinanie, 6.2.2', () => {});"],
  ['nazwany jest inny ustęp', "kroki.push({ punkt: '6.2.2(1)' });", "it('ścinanie, 6.2.2(6)', () => {});"],
  ['z dwóch punktów test nazywa jeden', "kroki.push({ punkt: '8.3(3), 8.4.4(1)' });", "it('zagięcie, 8.3(3)', () => {});"],
  ['punkt innej normy', "kroki.push({ punkt: 'EC7, 6.5.4' });", "it('mimośród', () => {});"],
])('zatrzymuje: %s', (_, rachunek, test) => {
  expect(sprawdz(rachunek, test)).toEqual([expect.stringContaining(PUNKT_BEZ_TESTU)]);
});

it.each([
  ['punkt nazwany w tytule testu', "kroki.push({ punkt: '6.2.2(1)' });", "it('ścinanie bez strzemion, 6.2.2(1)', () => {});"],
  ['wzór w nawiasie idzie z punktem', "kroki.push({ punkt: '5.2(5) (5.1)' });", "it('imperfekcja, 5.2(5)', () => {});"],
  ['punkt innej normy bez jej roku', "kroki.push({ punkt: 'PN-EN 1991-1-4, 7.2.2(1)' });", "it('wiatr, 7.2.2(1)', () => {});"],
  ['zasada z mechaniki i z zajęć', "kroki.push({ punkt: '' }, { punkt: 'zasada z zajęć' });", "it('równowaga', () => {});"],
])('przepuszcza: %s', (_, rachunek, test) => {
  expect(sprawdz(rachunek, test)).toEqual([]);
});
