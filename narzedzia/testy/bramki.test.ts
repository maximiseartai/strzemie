import { afterAll, describe, it } from 'vitest';

import { DLUG, konfiguracja, posprzataj, probneRepo, repoZDlugiem } from './proba-repo.ts';

const STARY = 'pakiety/stary.ts';

const NOWY = 'pakiety/nowy.ts';

const EKRAN = 'aplikacja/web/src/uklad/Plotno.tsx';

const JEDEN_KOMENTARZ = '// powód\nexport const a = 1;\n';

const DWA_KOMENTARZE = '// powód\nexport const a = 1; // drugi\n';

const CZYSTY = 'export const a = 1;\n';

const WYLACZ_OXLINT = ['oxlint', 'disable'].join('-');

const WYLACZ_ESLINT = ['eslint', 'disable'].join('-');

function plikOWierszach(liczba: number): string {
  return Array.from({ length: liczba }, (_, i) => `export const a${i} = ${i};\n`).join('');
}

afterAll(posprzataj);

describe.concurrent('nowy plik nie może mieć żadnej uwagi', () => {
  const proby: readonly (readonly [string, string, string, string])[] = [
    ['komentarz w TypeScripcie', NOWY, JEDEN_KOMENTARZ, 'repo/bez-komentarzy, jest 1, wolno 0'],
    ['opis JSDoc', NOWY, '/** opis */\nexport const a = 1;\n', 'repo/bez-komentarzy'],
    ['komentarz w JSX', 'aplikacja/nowy.tsx', 'export const A = () => <p>{/* x */}</p>;\n', 'repo/bez-komentarzy'],
    ['komentarz w CSS', 'aplikacja/nowy.css', 'a { color: red; } /* x */\n', 'repo/bez-komentarzy'],
    ['komentarz w YAML', '.github/workflows/nowy.yml', 'a: 1 # x\n', 'repo/bez-komentarzy'],
    ['dyrektywa Oxlinta', NOWY, `/* ${WYLACZ_OXLINT} */\nexport const a = 1;\n`, 'repo/dyrektywa-lintu'],
    ['dyrektywa ESLinta nie ukrywa uwag', NOWY, `/* ${WYLACZ_ESLINT} */\ndebugger;\n`, 'no-debugger'],
    ['własny limit czasu testu', 'pakiety/a/testy/nowy.test.ts', "import { it } from 'vitest';\n\nit.each([1, 2])('x %i', () => {}, 60_000);\n", 'repo/jeden-limit-czasu'],
    ['własny limit czasu w opcjach', 'pakiety/a/testy/nowy.test.ts', "import { it } from 'vitest';\n\nit('x', { timeout: 60_000 }, () => {});\n", 'repo/jeden-limit-czasu'],
    ['zwijana część z Base UI poza wspólnym komponentem', EKRAN, "import { Collapsible } from '@base-ui/react/collapsible';\n\nexport const a = Collapsible;\n", 'repo/jedno-zwijanie'],
    ['zwijana lista z Base UI poza wspólnym komponentem', EKRAN, "import { Accordion } from '@base-ui/react/accordion';\n\nexport const a = Accordion;\n", 'repo/jedno-zwijanie'],
    ['układ, który jedzie pod palcem', 'aplikacja/nowy.css', '.a {\n  transition:\n    opacity 200ms,\n    height 200ms;\n}\n', 'repo/uklad-bez-ruchu'],
    ['drugi axe', 'aplikacja/web/e2e/nowy.test.ts', "import { AxeBuilder } from '@axe-core/playwright';\n\nexport const a = AxeBuilder;\n", 'repo/jeden-axe'],
    ['drugi axe wczytany w trakcie', 'aplikacja/web/e2e/nowy.test.ts', "export const a = import('axe-core');\n", 'repo/jeden-axe'],
    [
      'ekran, który gubi ostrzeżenia rachunku',
      'aplikacja/web/src/nowy.ts',
      "import { policzUklad, type Uklad } from '@strzemie/uklady';\n\nexport const stoi = (u: Uklad) => policzUklad(u).ok;\n",
      'repo/ostrzezenia-rachunku',
    ],
    ['druga kamera: kółko', EKRAN, "document.body.addEventListener('wheel', () => {}, { passive: false });\n", 'repo/jedna-kamera'],
    ['druga kamera: kółko w React', EKRAN, 'export const A = () => <div onWheel={() => {}} />;\n', 'repo/jedna-kamera'],
    ['druga kamera: sterowanie z three.js', EKRAN, "import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';\n\nexport const b = OrbitControls;\n", 'repo/jedna-kamera'],
    ['druga kamera: ruch poza prawem', EKRAN, "import { useKamera } from '../kamera/ekran.ts';\n\nuseKamera.setState({ cx: 0 });\n", 'repo/jedna-kamera'],
    ['druga kamera: własne prawo ruchu', EKRAN, "import { RuchKamery } from '../kamera/prawo.ts';\n\nexport const ruch = new RuchKamery();\n", 'repo/jedna-kamera'],
    ['1001 wierszy', NOWY, plikOWierszach(1001), 'max-lines, jest 1001, wolno 0'],
    ['badania w repo', 'research/30-nowe.md', '# x\n', 'repo/wiedza-poza-repo'],
    ['nieznany typ pliku', '.eslintignore', 'pakiety\n', 'repo/nieznany-plik'],
    ['błąd składni', NOWY, 'const = ;\n', 'oxlint/blad'],
  ];

  for (const [nazwa, plik, tresc, powod] of proby) {
    it(nazwa, async ({ expect }) => {
      const repo = await repoZDlugiem({ [STARY]: JEDEN_KOMENTARZ });

      await repo.zapisz({ [plik]: tresc });

      const lint = await repo.lint();

      expect(lint.wyjscie).toContain(powod);
      expect(lint.kod).toBe(1);

      const dlug = await repo.czytaj(DLUG);

      expect((await repo.zapiszDlug()).kod).toBe(1);
      expect(await repo.czytaj(DLUG)).toBe(dlug);
    });
  }
});

describe.concurrent('stary plik nie może mieć więcej uwag niż zapisano', () => {
  it('drugi komentarz', async ({ expect }) => {
    const repo = await repoZDlugiem({ [STARY]: JEDEN_KOMENTARZ });

    expect((await repo.lint()).kod).toBe(0);
    await repo.zapisz({ [STARY]: DWA_KOMENTARZE });

    const { kod, wyjscie } = await repo.lint();

    expect(wyjscie).toContain('jest 2, wolno 1');
    expect(kod).toBe(1);
  });

  it('dyrektywa zamiast dawnego komentarza', async ({ expect }) => {
    const repo = await repoZDlugiem({ [STARY]: JEDEN_KOMENTARZ });

    await repo.zapisz({ [STARY]: `/* ${WYLACZ_OXLINT} */\nexport const a = 1; // drugi\n` });

    const { kod, wyjscie } = await repo.lint();

    expect(wyjscie).toContain('repo/dyrektywa-lintu');
    expect(kod).toBe(1);
  });

  it('za długi plik nie rośnie, a puste wiersze się nie liczą', async ({ expect }) => {
    const repo = await repoZDlugiem({ [STARY]: plikOWierszach(1100) });

    await repo.zapisz({ [STARY]: plikOWierszach(1100).replaceAll('\n', '\n\n') });
    expect((await repo.lint()).kod).toBe(0);
    await repo.zapisz({ [STARY]: plikOWierszach(1101) });

    const { kod, wyjscie } = await repo.lint();

    expect(wyjscie).toContain('max-lines, jest 1101, wolno 1100');
    expect(kod).toBe(1);
  });
});

describe.concurrent('dług nie przechodzi do innego pliku', () => {
  it('kod przeniesiony do nowego pliku', async ({ expect }) => {
    const repo = await repoZDlugiem({ [STARY]: DWA_KOMENTARZE });

    await repo.zapisz({ [STARY]: CZYSTY, [NOWY]: DWA_KOMENTARZE });

    const { kod, wyjscie } = await repo.lint();

    expect(wyjscie).toContain(`${NOWY}: repo/bez-komentarzy, jest 2, wolno 0`);
    expect(kod).toBe(1);
    expect((await repo.zapiszDlug()).kod).toBe(1);
  });

  it('zmiana nazwy pliku', async ({ expect }) => {
    const repo = await repoZDlugiem({ [STARY]: JEDEN_KOMENTARZ });

    await repo.git('mv', STARY, NOWY);

    const { kod, wyjscie } = await repo.lint();

    expect(wyjscie).toContain(`${NOWY}: repo/bez-komentarzy, jest 1, wolno 0`);
    expect(wyjscie).toContain('tych plików już nie ma');
    expect(kod).toBe(1);
    expect((await repo.zapiszDlug()).kod).toBe(1);
  });
});

describe.concurrent('zapisany dług może tylko maleć', () => {
  it('liczba podniesiona ręcznie', async ({ expect }) => {
    const repo = await repoZDlugiem({ [STARY]: JEDEN_KOMENTARZ });

    await repo.zapisz({ [STARY]: DWA_KOMENTARZE, [DLUG]: (await repo.czytaj(DLUG)).replace(':1}', ':2}') });

    const { kod, wyjscie } = await repo.lint();

    expect(wyjscie).toContain('zapisano 2, a wcześniej było 1');
    expect(kod).toBe(1);
  });

  it('liczba podniesiona w commicie wypchniętym prosto na main', async ({ expect }) => {
    const repo = await repoZDlugiem({ [STARY]: JEDEN_KOMENTARZ });

    await repo.git('switch', '--quiet', 'main');

    const przed = (await repo.git('rev-parse', 'HEAD')).wyjscie.trim();

    await repo.zapisz({ [STARY]: DWA_KOMENTARZE, [DLUG]: (await repo.czytaj(DLUG)).replace(':1}', ':2}') });
    await repo.commit();

    expect((await repo.lint(przed)).wyjscie).toContain('zapisano 2, a wcześniej było 1');
    expect((await repo.lint('0123456789abcdef0123456789abcdef01234567')).kod).toBe(1);
  });

  it('liczba, która nie jest liczbą', async ({ expect }) => {
    const repo = await repoZDlugiem({ [STARY]: JEDEN_KOMENTARZ });

    await repo.zapisz({ [DLUG]: (await repo.czytaj(DLUG)).replace(':1}', ':"dużo"}') });

    expect((await repo.lint()).wyjscie).toContain('nie jest liczbą całkowitą');
  });

  it('mniejszy dług przechodzi i zapisuje się poleceniem', async ({ expect }) => {
    const repo = await repoZDlugiem({ [STARY]: DWA_KOMENTARZE });

    await repo.zapisz({ [STARY]: JEDEN_KOMENTARZ });

    const lint = await repo.lint();

    expect(lint.wyjscie).toContain('Dług zmalał o 1');
    expect(lint.kod).toBe(0);
    expect((await repo.zapiszDlug()).kod).toBe(0);
    expect(await repo.czytaj(DLUG)).toContain('{"repo/bez-komentarzy":1}');
  });

  it('spłacony dług usuwa plik, a jego brak znaczy zero', async ({ expect }) => {
    const repo = await repoZDlugiem({ [STARY]: JEDEN_KOMENTARZ });

    await repo.zapisz({ [STARY]: CZYSTY });
    expect((await repo.zapiszDlug()).kod).toBe(0);
    await expect(repo.czytaj(DLUG)).rejects.toThrow('ENOENT');
    expect((await repo.lint()).kod).toBe(0);
    await repo.zapisz({ [STARY]: JEDEN_KOMENTARZ });
    expect((await repo.lint()).kod).toBe(1);
  });

  it('spłaconego i scalonego długu nie da się założyć od nowa', async ({ expect }) => {
    const repo = await repoZDlugiem({ [STARY]: CZYSTY });

    await repo.zapisz({ [STARY]: JEDEN_KOMENTARZ });
    expect((await repo.zapiszDlug()).kod).toBe(1);
    await repo.zapisz({ [DLUG]: `{"${STARY}":{"repo/bez-komentarzy":1}}` });
    expect((await repo.lint()).wyjscie).toContain('zapisano 1, a wcześniej było 0');
  });
});

describe.concurrent('dług można założyć tylko tam, gdzie go nie było', () => {
  it('na main bez pliku z długiem powstaje jednym poleceniem', async ({ expect }) => {
    const repo = await probneRepo({ [STARY]: DWA_KOMENTARZE });

    const zBramka = await repo.czytaj('.oxlintrc.json');

    await repo.zapisz({ '.oxlintrc.json': '{}' });
    await repo.commit();
    await repo.zapisz({ '.oxlintrc.json': zBramka });
    expect((await repo.lint()).kod).toBe(1);
    expect((await repo.zapiszDlug()).kod).toBe(0);
    expect((await repo.lint()).kod).toBe(0);
  });

  it('nowa reguła w konfiguracji dostaje swój dług, a dawne dalej nie rosną', async ({ expect }) => {
    const repo = await repoZDlugiem({ [STARY]: '// powód\nexport const a = 1 as number;\n' });

    await repo.zapisz({ '.oxlintrc.json': await konfiguracja({ 'typescript/consistent-type-assertions': ['error', { assertionStyle: 'never' }] }) });
    expect((await repo.lint()).kod).toBe(1);
    expect((await repo.zapiszDlug()).kod).toBe(0);
    expect((await repo.lint()).kod).toBe(0);
    await repo.zapisz({ [STARY]: '// powód\nexport const a = 1 as number; // drugi\n' });
    expect((await repo.zapiszDlug()).kod).toBe(1);
  });
});

describe.concurrent('lintu nie da się ominąć plikiem obok', () => {
  it('konfiguracja w podkatalogu', async ({ expect }) => {
    const repo = await repoZDlugiem({ [STARY]: CZYSTY });

    await repo.zapisz({ 'pakiety/.oxlintrc.json': '{"rules":{"no-debugger":"off"}}', [NOWY]: 'debugger;\n' });

    expect((await repo.lint()).wyjscie).toContain('no-debugger');
  });

  it('plik z .gitignore dodany do repo na siłę', async ({ expect }) => {
    const repo = await repoZDlugiem({ [STARY]: CZYSTY });

    await repo.zapisz({ '.gitignore': 'nowy.ts\n', [NOWY]: JEDEN_KOMENTARZ });
    expect((await repo.lint()).kod).toBe(0);
    await repo.git('add', '--force', NOWY);
    expect((await repo.lint()).kod).toBe(1);
  });
});

describe.concurrent('dobry kod przechodzi', () => {
  it('adres w napisie, ukośniki w wyrażeniu regularnym, wiersz licencji i #!', async ({ expect }) => {
    const repo = await repoZDlugiem({ [STARY]: CZYSTY });

    await repo.zapisz({
      'pakiety/adres.ts': "export const adres = 'https://example.com/#a // b';\n",
      'pakiety/wyrazenie.ts': 'export const wyrazenie = /^https?:\\/\\/[/*]+/u;\n',
      'pakiety/szablon.ts': 'export const szablon = `/* ${1 + 1} // */`;\n',
      'pakiety/przejete.ts': `// Licencja MIT, © 2026 Jan Przykładowy, https://example.com/kod\n${CZYSTY}`,
      'narzedzia/program.mjs': `#!/usr/bin/env node\n${CZYSTY}`,
      'narzedzia/tysiac.ts': plikOWierszach(1000).replaceAll('\n', '\n\n'),
    });

    const { kod, wyjscie } = await repo.lint();

    expect(wyjscie).toContain('dług 0 uwag');
    expect(kod).toBe(0);
  });

  const proby: readonly (readonly [string, string, string])[] = [
    ['wątek dostaje wiadomość bez adresu docelowego', 'aplikacja/watek.ts', "export function wyslij(watek: Worker): void {\n  watek.postMessage('policz');\n}\n"],
    ['fixtura Playwrighta rozpakowuje pusty obiekt', 'aplikacja/fixtura.ts', 'export const fixtura = async ({}, use: (liczba: number) => Promise<void>): Promise<void> => use(1);\n'],
    ['Vite daje wątkowi domyślny eksport', 'aplikacja/start.ts', "import Watek from './watek.ts?worker';\n\nexport const watek = new Watek();\n"],
    ['test z listą liczb i powtórzeniem', 'pakiety/a/testy/nowy.test.ts', "import { it } from 'vitest';\n\nit.each([1000, 2000])('x %i', { retry: 2 }, () => {});\n"],
    ['krzyżyk w napisie YAML', '.github/workflows/nowy.yml', 'a: "x # y"\n'],
  ];

  for (const [nazwa, plik, tresc] of proby) {
    it(nazwa, async ({ expect }) => {
      const repo = await repoZDlugiem({ [STARY]: CZYSTY, 'aplikacja/watek.ts': 'export {};\n' });

      await repo.zapisz({ [plik]: tresc });

      expect(await repo.lint()).toMatchObject({ kod: 0 });
    });
  }
});
