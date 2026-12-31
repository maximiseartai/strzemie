import { existsSync, readFileSync } from 'node:fs';

import { expect, it } from 'vitest';

import { plikiRepo } from '../lint/pliki.ts';
import { DRUGI_RACHUNEK, pozaWlascicielem, ZASADY } from '../lint/wlasciciele.ts';

const PLIK = 'pakiety/silnik/src/sgn/nowy.ts';

it.each([
  'const polowa = Math.min(podpora.szerokosc / 2000, zasieg / 2);',
  'const lico = podpora.x + (znak * podpora.szerokosc) / 2000;',
  'const pol = Math.max(p.szerokosc / 2000, 0.1 * h);',
  'return a - (zamocowana(p) ? 0 : podpory[k]!.szerokosc / 2);',
  'const lico = podpora.x + Math.max((podpora.szerokosc * MM) / 2, 0.06 * h);',
])('zatrzymuje drugi rachunek lica: %s', (linia) => {
  expect(pozaWlascicielem(PLIK, () => linia)).toEqual([expect.objectContaining({ plik: PLIK, linia: 1, regula: DRUGI_RACHUNEK })]);
});

it.each(['const zasieg = Math.min(h / 3000, 0.5);', 'const polowa = b / 2 + h / 3;'])('zatrzymuje drugi rachunek długości podwieszenia: %s', (linia) => {
  expect(pozaWlascicielem(PLIK, () => linia)).toEqual([expect.objectContaining({ plik: PLIK, linia: 1, regula: DRUGI_RACHUNEK })]);
});

it.each(["const pod = 'Rys i przebicia program nie sprawdza.';", 'return `Rysy ${x}. Program jeszcze nie sprawdza pożaru.`;', "const Z = 'Liczona sprężyście, bez rys w betonie.';"])('zatrzymuje zastrzeżenie wpisane na ekranie, którego agent by nie powtórzył: %s', (linia) => {
  expect(pozaWlascicielem(PLIK, () => linia)).toEqual([expect.objectContaining({ regula: DRUGI_RACHUNEK })]);
});

it('przepuszcza szerokość podpory do docisku i szerokości napisów', () => {
  const docisk = 'const sigma = (R * 1e3) / (podpora.szerokosc * b);\nconst lewa = pole.lewa + pole.szerokosc / 2;';

  expect(pozaWlascicielem(PLIK, () => docisk)).toEqual([]);
});

it('każdy właściciel i wyjątek istnieje i naprawdę liczy to, na co ma zgodę', () => {
  for (const { wlasciciel, wyjatki, zakazane } of ZASADY) {
    expect(existsSync(wlasciciel), wlasciciel).toBe(true);

    for (const plik of wyjatki.keys()) {
      expect(readFileSync(plik, 'utf8'), plik).toMatch(zakazane);
    }
  }
});

it('w źródłach nikt nie liczy tego sam', () => {
  expect(plikiRepo().flatMap((plik) => pozaWlascicielem(plik, () => readFileSync(plik, 'utf8')))).toEqual([]);
});
