import { afterAll, describe, it } from 'vitest';

import { REGULY } from '../oxlint/repo/index.ts';

import { partieBezPowtorzonychPlikow, sprawdzRazem, type ZlyPlik } from './partie-zlych-plikow.ts';
import { posprzataj } from './proba-repo.ts';
import { JEDEN_KOMENTARZ, NOWY, plikOWierszach, WYLACZ_OXLINT } from './probne-pliki.ts';

const WYLACZ_ESLINT = ['eslint', 'disable'].join('-');

afterAll(posprzataj);

describe.concurrent('nowy plik nie może mieć żadnej uwagi', () => {
  const proby: readonly ZlyPlik[] = [
    { nazwa: 'komentarz w TypeScripcie', plik: NOWY, tresc: JEDEN_KOMENTARZ, powod: 'repo/bez-komentarzy, jest 1, wolno 0' },
    { nazwa: 'komentarz w CSS', plik: 'aplikacja/nowy.css', tresc: 'a { color: red; } /* x */\n', powod: 'repo/bez-komentarzy' },
    { nazwa: 'komentarz w YAML', plik: '.github/workflows/nowy.yml', tresc: 'a: 1 # x\n', powod: 'repo/bez-komentarzy' },
    { nazwa: 'dyrektywa Oxlinta', plik: NOWY, tresc: `/* ${WYLACZ_OXLINT} */\nexport const a = 1;\n`, powod: 'repo/dyrektywa-lintu' },
    { nazwa: 'dyrektywa ESLinta nie ukrywa uwag', plik: NOWY, tresc: `/* ${WYLACZ_ESLINT} */\ndebugger;\n`, powod: 'no-debugger' },
    { nazwa: 'układ, który jedzie pod palcem', plik: 'aplikacja/nowy.css', tresc: '.a {\n  transition:\n    opacity 200ms,\n    height 200ms;\n}\n', powod: 'repo/uklad-bez-ruchu' },
    { nazwa: '1001 wierszy', plik: NOWY, tresc: plikOWierszach(1001), powod: 'max-lines, jest 1001, wolno 0' },
    { nazwa: 'badania w repo', plik: 'research/30-nowe.md', tresc: '# x\n', powod: 'repo/wiedza-poza-repo' },
    { nazwa: 'nieznany typ pliku', plik: '.eslintignore', tresc: 'pakiety\n', powod: 'repo/nieznany-plik' },
    { nazwa: 'błąd składni', plik: NOWY, tresc: 'const = ;\n', powod: 'oxlint/blad' },
    { nazwa: 'koniec programu, który ucina własny wydruk', plik: 'narzedzia/nowe.ts', tresc: "console.error('długi wydruk');\nprocess.exit(1);\n", powod: 'unicorn/no-process-exit' },
    ...Object.entries(REGULY).flatMap(([id, { zle }]) => zle.map((zly) => ({ ...zly, powod: `repo/${id}` }))),
  ];

  for (const partia of partieBezPowtorzonychPlikow(proby)) {
    const sprawdzona = sprawdzRazem(partia);

    for (const { nazwa, plik, powod } of partia) {
      it(nazwa, async ({ expect }) => {
        const { lint, zapis, dlugPrzed, dlugPo } = await sprawdzona();

        expect(lint.wyjscie).toContain(`${plik}: ${powod}`);
        expect(lint.kod).toBe(1);
        expect(zapis.wyjscie).toContain(`${plik}: ${powod}`);
        expect(zapis.kod).toBe(1);
        expect(dlugPo).toBe(dlugPrzed);
      });
    }
  }
});
