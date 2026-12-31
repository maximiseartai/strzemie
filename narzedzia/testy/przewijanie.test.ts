import { describe, expect, it } from 'vitest';

import { PRZEWIJANIE, sprawdzPrzewijanie } from '../lint/przewijanie.ts';

const PLIK = 'aplikacja/web/src/a/a.module.css';

const uwagi = (tresc: string, plik = PLIK): string[] => sprawdzPrzewijanie(plik, () => tresc).map(({ regula, linia }) => `${regula}:${linia}`);

describe('przewijany obszar trzyma napisy dla czytnika', () => {
  it.each([
    ['dokument, który przewija się sam', '.strona {\n  height: 100%;\n  overflow: auto;\n}', 1],
    ['szeroka tabela', '.a { color: red; }\n.przewin { overflow-x: auto; }', 2],
    ['tylko na telefonie', '@media (max-width: 47.99em) {\n  .obszar {\n    overflow-y: scroll;\n  }\n}', 2],
    ['pozycja u innej klasy', '.b { position: relative; }\n.a > .c { overflow: auto; }', 2],
    ['pozycja w komentarzu', '.a {\n  /* position: relative; */\n  overflow: auto;\n}', 1],
  ])('odpada: %s', (_, tresc, linia) => {
    expect(uwagi(tresc)).toEqual([`${PRZEWIJANIE}:${linia}`]);
  });

  it.each([
    ['pozycja obok', '.a { position: relative; overflow: auto; }'],
    ['pozycja tej samej klasy w innej regule', ".srodek { position: absolute; }\n.uklad:not([data-strona]) .srodek[data-dokument] { overflow-y: auto; }"],
    ['ucięte bez przewijania', '.a { overflow: hidden; }\n.b { overflow: clip; }'],
  ])('przechodzi: %s', (_, tresc) => {
    expect(uwagi(tresc)).toEqual([]);
  });

  it('nie patrzy poza style strony', () => {
    expect(uwagi('.a { overflow: auto; }', 'weryfikacja/a.css')).toEqual([]);
  });
});
