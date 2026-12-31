import { describe, expect, it } from 'vitest';

import { DYREKTYWA, KOMENTARZ, NIECZYTELNY, NIEZNANY, sprawdzReszte } from '../lint/reszta.ts';

function reguly(plik: string, tresc: string): string[] {
  return sprawdzReszte(plik, () => tresc).map(({ regula, linia }) => `${regula}:${linia}`);
}

describe('pliki spoza Oxlinta: co odpada', () => {
  it.each([
    ['YAML w osobnej linii', 'a.yml', '# x\na: 1\n', `${KOMENTARZ}:1`],
    ['pierwsza linia bloku run', 'a.yml', 'run: |\n  # x\n  echo hi\n', `${KOMENTARZ}:2`],
    ['ostatnia linia bloku run', 'a.yaml', 'jobs:\n  a:\n    steps:\n      - run: |\n          echo hi\n          # x\n', `${KOMENTARZ}:6`],
    ['komentarz w JSON', 'a.json', '{\n  // x\n  "a": 1\n}\n', `${NIECZYTELNY}:1`],
    ['klucz // w JSON', 'a.json', '{\n  "a": {"// b": 1}\n}\n', `${KOMENTARZ}:2`],
    ['CSS', 'a.css', 'a { color: red; }\n/* x */\n', `${KOMENTARZ}:2`],
    ['CSS bez zamknięcia', 'a.css', 'a { color: red; } /* x', `${KOMENTARZ}:1`],
    ['.gitignore', '.gitignore', 'node_modules/\n  # x\n', `${KOMENTARZ}:2`],
    ['TOML za napisem', 'a.toml', 'a = "x # y" # z\n', `${KOMENTARZ}:1`],
    ['HTML', 'a.html', '<p>it\'s</p>\n<!-- x -->\n', `${KOMENTARZ}:2`],
    ['skrypt wpisany w HTML', 'a.html', '<script>\n  // x\n</script>\n', `${NIECZYTELNY}:1`],
    ['SVG', 'a.svg', '<svg><!-- x --></svg>\n', `${KOMENTARZ}:1`],
    ['dyrektywa Oxlinta', 'a.ts', `// ${['oxlint', 'disable-next-line'].join('-')} no-debugger\n`, `${DYREKTYWA}:1`],
    ['napisy macOS', 'a.strings', '"a" = "// x"; // y\n', `${KOMENTARZ}:1`],
    ['skrypt instalatora', 'a.nsh', '!macro a\n  ; x\n!macroend\n', `${KOMENTARZ}:2`],
    ['PowerShell za napisem', 'a.ps1', '$a = "# x"\n$b = 1 # y\n', `${KOMENTARZ}:2`],
    ['PowerShell na kilka linii', 'a.ps1', '<# x\n y #>\n$b = 1\n', `${KOMENTARZ}:1`],
    ['hook', 'narzedzia/hooki/pre-commit', '#!/bin/sh\n# x\nexec node a.ts\n', `${KOMENTARZ}:2`],
    ['nieznany typ', 'a.sql', 'SELECT 1;\n', `${NIEZNANY}:1`],
  ])('%s', (_, plik, tresc, uwaga) => {
    expect(reguly(plik, tresc)).toEqual([uwaga]);
  });
});

describe('pliki spoza Oxlinta: co przechodzi', () => {
  it.each([
    ['# w wartościach YAML', 'a.yml', 'a: "x # y"\nb: x#y\nc: ${{ github.token }}\n'],
    ['# w napisie YAML na dwie linie', 'a.yml', 'a: "pierwsza\n  # druga"\n'],
    ['# w bloku YAML, który nie jest skryptem', 'a.yml', 'opis: |\n  # nagłówek\n'],
    ['# w napisie w bloku run', 'a.yml', 'run: |\n  echo "#tag"\n'],
    ['// w wartościach JSON', 'a.json', '{"url": "https://example.com//a", "b": "//c"}\n'],
    ['/* i // w napisach CSS', 'a.css', 'a::before { content: "/* x */"; background: url("https://example.com//a.png"); }\n'],
    ['wiersz licencji w CSS', 'a.css', '/* Licencja MIT, © 2020-2026 Jan Przykładowy, https://example.com/styl */\na { color: red; }\n'],
    ['# w napisach TOML', 'a.toml', 'a = "x # y"\nb = \'# z\'\nc = """\n# w\n"""\n'],
    ['# w napisach PowerShella', 'a.ps1', "$a = '# x'\n"],
    ['skrypt z pliku', 'a.html', '<script type="module" src="/a.ts"></script>\n'],
    ['proza', 'a.md', '# Nagłówek\n<!-- x -->\n'],
  ])('%s', (_, plik, tresc) => {
    expect(reguly(plik, tresc)).toEqual([]);
  });
});
