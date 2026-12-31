import { describe, expect, it } from 'vitest';

import { sprawdzTylkoKomputer, TYLKO_KOMPUTER } from '../lint/tylko-komputer.ts';

const STYL = 'aplikacja/web/src/a/a.module.css';

const KOD = 'aplikacja/web/src/a/A.tsx';

const oWskaznik = (jaki: string): string => `(pointer: ${jaki})`;

const uwagi = (tresc: string, plik: string): string[] => sprawdzTylkoKomputer(plik, () => tresc).map(({ regula, linia }) => `${regula}:${linia}`);

describe('program jest na komputery', () => {
  it.each([
    ['układ telefonu', STYL, '.a { color: red; }\n@media (max-width: 37.49em) {\n  .a { color: blue; }\n}', 2],
    ['próg w pikselach', STYL, '@media (max-width: 480px) { .a { color: blue; } }', 1],
    ['próg zapisany nierównością', STYL, '@media (width < 30rem) { .a { color: blue; } }', 1],
    ['okno, które zawsze jest szersze', STYL, '@media (min-width: 37.5em) { .a { color: blue; } }', 1],
    ['drugi warunek w tym samym pytaniu', STYL, '@media (max-height: 40em), (max-width: 24em) { .a { color: blue; } }', 1],
    ['większe pole pod palec', STYL, `.a { color: red; }\n\n@media ${oWskaznik('coarse')} { .a { color: blue; } }`, 3],
    ['wysokość bez paska adresu', STYL, '.a { height: 100dvh; }', 1],
    ['wycięcie w ekranie', STYL, '.a { padding-bottom: env(safe-area-inset-bottom); }', 1],
    ['pytanie o palec w kodzie', KOD, `const dotykowy = useZapytanie('${oWskaznik('coarse')}');`, 1],
    ['próg w kodzie', KOD, "\nexport const TELEFON = '(max-width: 37.49em)';", 2],
    ['strona pod wycięcie', 'aplikacja/web/index.html', '<meta name="viewport" content="width=device-width, viewport-fit=cover">', 1],
  ])('odpada: %s', (_, plik, tresc, linia) => {
    expect(uwagi(tresc, plik)).toEqual([`${TYLKO_KOMPUTER}:${linia}`]);
  });

  it.each([
    ['pół ekranu', STYL, '@media (max-width: 47.99em) { .a { color: blue; } }'],
    ['wąski dokument w szerokim oknie', STYL, '@container kroki (max-width: 19em) { .a { color: blue; } }'],
    ['mysz i gładzik', STYL, `@media (hover: hover) and ${oWskaznik('fine')} { .a:hover { color: blue; } }`],
    ['niskie okno', STYL, '@media (max-height: 30em) { .a { color: blue; } }'],
    ['szerokość rzeczy, a nie okna', STYL, '.a { max-width: 20em; height: 100vh; }'],
    ['dotyk na ekranie laptopa', KOD, "const dotyk = event.pointerType === 'touch';"],
    ['test, a nie program', 'aplikacja/web/e2e/a.test.ts', `await page.emulateMedia('${oWskaznik('coarse')}');`],
  ])('przechodzi: %s', (_, plik, tresc) => {
    expect(uwagi(tresc, plik)).toEqual([]);
  });
});
