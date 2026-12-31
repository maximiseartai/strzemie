import { readFile } from 'node:fs/promises';

import { afterAll, describe, it } from 'vitest';

import { REGULY } from '../oxlint/repo/index.ts';

import { DLUG, posprzataj, repoZDlugiem, type Wynik } from './proba-repo.ts';
import { JEDEN_KOMENTARZ, NOWY, plikOWierszach, STARY, WYLACZ_OXLINT } from './probne-pliki.ts';

const WYLACZ_ESLINT = ['eslint', 'disable'].join('-');

interface ZlyPlik {
  readonly nazwa: string;
  readonly plik: string;
  readonly tresc: string;
  readonly powod: string;
}

interface SprawdzonaPartia {
  readonly lint: Wynik;
  readonly zapis: Wynik;
  readonly dlugPrzed: string;
  readonly dlugPo: string;
}

function partieBezPowtorzonychPlikow(zlePliki: readonly ZlyPlik[]): ZlyPlik[][] {
  const partie: ZlyPlik[][] = [];

  for (const zly of zlePliki) {
    const wolna = partie.find((partia) => partia.every(({ plik }) => plik !== zly.plik));

    if (wolna) {
      wolna.push(zly);
    } else {
      partie.push([zly]);
    }
  }

  return partie;
}

function sprawdzRazem(partia: readonly ZlyPlik[]): () => Promise<SprawdzonaPartia> {
  let wynik: Promise<SprawdzonaPartia> | undefined;

  const sprawdz = async (): Promise<SprawdzonaPartia> => {
    const repo = await repoZDlugiem({ [STARY]: JEDEN_KOMENTARZ });

    await repo.zapisz(Object.fromEntries(partia.map(({ plik, tresc }) => [plik, tresc])));

    const lint = await repo.lint();

    const dlugPrzed = await repo.czytaj(DLUG);

    const zapis = await repo.zapiszDlug();

    return { lint, zapis, dlugPrzed, dlugPo: await repo.czytaj(DLUG) };
  };

  return () => (wynik ??= sprawdz());
}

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

describe('dobry kod nie dostaje uwag tej reguły', () => {
  const dobre = Object.entries(REGULY).flatMap(([id, { dobre: przyklady = [] }]) => przyklady.map((przyklad) => ({ ...przyklad, regula: `repo/${id}` })));

  for (const partia of partieBezPowtorzonychPlikow(dobre.map(({ regula, ...przyklad }) => ({ ...przyklad, powod: regula })))) {
    const sprawdzona = sprawdzRazem(partia);

    for (const { nazwa, plik, powod } of partia) {
      it(`${powod}: ${nazwa}`, async ({ expect }) => {
        expect((await sprawdzona()).lint.wyjscie).not.toContain(`${plik}: ${powod}`);
      });
    }
  }
});

describe('każda reguła z narzedzia/oxlint/repo/reguly', () => {
  for (const [nazwa, { zle }] of Object.entries(REGULY)) {
    it(`${nazwa} jest włączona i ma przykład złego kodu`, async ({ expect }) => {
      const { rules } = JSON.parse(await readFile(new URL('../../.oxlintrc.json', import.meta.url), 'utf8'));

      expect(rules).toHaveProperty([`repo/${nazwa}`], 'error');
      expect(zle.length).toBeGreaterThan(0);
    });
  }
});
