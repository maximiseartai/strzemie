import { describe, expect, it } from 'vitest';

import { wybierzTesty } from '../szybko/wybierz-testy.ts';

const GRAF = new Map([
  ['pakiety/strop/src/dobierz.ts', ['pakiety/strop/testy/dobierz.test.ts', 'aplikacja/web/testy/strop.test.ts']],
  ['aplikacja/web/src/scena/kadr.ts', ['aplikacja/web/testy/kamera.test.ts', 'aplikacja/web/testy/strop.test.ts']],
  ['pakiety/silnik/src/model.ts', ['pakiety/silnik/testy/model.test.ts']],
]);

describe('szybkie sprawdzenie', () => {
  it('puszcza testy, które importują zmienione pliki, każdy raz', () => {
    expect(wybierzTesty(['pakiety/strop/src/dobierz.ts', 'aplikacja/web/src/scena/kadr.ts', 'docs/STROP.md'], GRAF)).toMatchObject({
      wszystkie: false,
      testy: ['aplikacja/web/testy/kamera.test.ts', 'aplikacja/web/testy/strop.test.ts', 'pakiety/strop/testy/dobierz.test.ts'],
    });
  });

  it.each([
    ['silnik', 'pakiety/silnik/src/model.ts'],
    ['układy', 'pakiety/uklady/src/statyka/podzial.ts'],
    ['ustawienia testów', 'narzedzia/vitest/ustawienia.ts'],
    ['plik, którego żaden test nie importuje', 'pakiety/zestaw/src/robotnik.ts'],
    ['dane czytane z dysku', 'pakiety/zadania/testy/dane/temat.json'],
    ['zależności', 'package-lock.json'],
  ])('przy niepewności puszcza wszystko: %s', (_, plik) => {
    expect(wybierzTesty(['pakiety/strop/src/dobierz.ts', plik], GRAF)).toMatchObject({ wszystkie: true, dlaczego: expect.stringContaining(plik) });
  });

  it('pomoc testów przeglądarki puszcza te zwykłe testy, które ją importują', () => {
    expect(wybierzTesty(['aplikacja/web/e2e/schematy.ts', 'aplikacja/web/e2e/krok.ts'], new Map([['aplikacja/web/e2e/schematy.ts', ['aplikacja/web/testy/uklad-belka.test.ts']]]))).toMatchObject({ wszystkie: false, testy: ['aplikacja/web/testy/uklad-belka.test.ts'] });
  });

  it('sama dokumentacja nie wymaga testów', () => {
    expect(wybierzTesty(['README.md'], GRAF)).toMatchObject({ wszystkie: false, testy: [] });
  });
});
