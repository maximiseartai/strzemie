import { afterAll, describe, it } from 'vitest';

import { ODSTEP } from '../lint/odstepy.ts';
import { REGULY_POZA_OXLINTEM } from '../lint/podstawa.ts';

import { DLUG, konfiguracja, posprzataj, probneRepo, repoZDlugiem } from './proba-repo.ts';
import { JEDEN_KOMENTARZ, NOWY, plikOWierszach, STARY, WYLACZ_OXLINT } from './probne-pliki.ts';

const DWA_KOMENTARZE = '// powód\nexport const a = 1; // drugi\n';

const TRZY_KOMENTARZE = '// powód\nexport const a = 1; // drugi\n// trzeci\n';

const CZYSTY = 'export const a = 1;\n';

const dlugZNowym = (nowy: number): string => JSON.stringify({ [STARY]: { 'repo/bez-komentarzy': 1 }, [NOWY]: { 'repo/bez-komentarzy': nowy } });

afterAll(posprzataj);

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

  it('dług spłacony w poprzednim commicie nie wraca, choć na main jest jeszcze większy', async ({ expect }) => {
    const repo = await repoZDlugiem({ [STARY]: DWA_KOMENTARZE });

    await repo.zapisz({ [STARY]: JEDEN_KOMENTARZ });
    expect((await repo.zapiszDlug()).kod).toBe(0);
    await repo.commit();
    await repo.zapisz({ [STARY]: DWA_KOMENTARZE });

    const zapis = await repo.zapiszDlug();

    expect(zapis.wyjscie).toContain('jest 2, wolno 1');
    expect(zapis.kod).toBe(1);
    expect(await repo.czytaj(DLUG)).toContain(':1}');
    await repo.zapisz({ [DLUG]: (await repo.czytaj(DLUG)).replace(':1}', ':2}') });
    expect((await repo.lint()).wyjscie).toContain('zapisano 2, a wcześniej było 1');
  });

  it('w trakcie scalania dwóch gałęzi wolno tyle, ile miała ta z większym długiem, i ani jednej uwagi więcej', async ({ expect }) => {
    const repo = await repoZDlugiem({ [STARY]: TRZY_KOMENTARZE });

    await repo.zapisz({ [STARY]: DWA_KOMENTARZE });
    await repo.zapiszDlug();
    await repo.commit();
    await repo.git('switch', '--quiet', '--create', 'druga', 'main');
    await repo.zapisz({ [STARY]: JEDEN_KOMENTARZ });
    await repo.zapiszDlug();
    await repo.commit();
    await repo.git('merge', '--no-commit', '--no-ff', '--strategy-option', 'theirs', 'praca');
    await repo.zapisz({ [STARY]: DWA_KOMENTARZE });
    expect((await repo.zapiszDlug()).kod).toBe(0);
    await repo.zapisz({ [STARY]: TRZY_KOMENTARZE });
    expect((await repo.zapiszDlug()).wyjscie).toContain('jest 3, wolno 2');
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

  it('w trakcie wciągania main dług z main nie jest nowy, a wyższy niż na main dalej nie przechodzi', async ({ expect }) => {
    const repo = await repoZDlugiem({ [STARY]: JEDEN_KOMENTARZ });

    const galaz = (await repo.git('branch', '--show-current')).wyjscie.trim();

    await repo.git('switch', '--quiet', 'main');
    await repo.zapisz({ [NOWY]: JEDEN_KOMENTARZ, [DLUG]: dlugZNowym(1) });
    await repo.commit();
    await repo.git('switch', '--quiet', galaz);
    await repo.git('merge', '--no-commit', '--no-ff', 'main');

    const lint = await repo.lint();

    expect(lint.kod, lint.wyjscie).toBe(0);
    await repo.zapisz({ [NOWY]: DWA_KOMENTARZE, [DLUG]: dlugZNowym(2) });
    expect((await repo.lint()).wyjscie).toContain('zapisano 2, a wcześniej było 1');
  });

  it('w trakcie scalania main wolno tyle, ile ma już scalany main, i ani jednej uwagi więcej', async ({ expect }) => {
    const repo = await repoZDlugiem({ [STARY]: JEDEN_KOMENTARZ });

    await repo.zapisz({ [NOWY]: CZYSTY });
    await repo.commit();
    await repo.git('switch', '--quiet', 'main');
    await repo.zapisz({ [STARY]: DWA_KOMENTARZE, [DLUG]: (await repo.czytaj(DLUG)).replace(':1}', ':2}') });
    await repo.commit();
    await repo.git('switch', '--quiet', 'praca');
    await repo.git('merge', '--quiet', '--no-commit', '--no-ff', 'main');

    const { kod, wyjscie } = await repo.lint();

    expect(kod, wyjscie).toBe(0);

    await repo.zapisz({ [STARY]: `${DWA_KOMENTARZE}// trzeci\n`, [DLUG]: (await repo.czytaj(DLUG)).replace(':2}', ':3}') });
    expect((await repo.lint()).wyjscie).toContain('zapisano 3, a wcześniej było 2');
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
    const repo = await repoZDlugiem({ [STARY]: '// powód\nexport const a = 1;\n' });

    await repo.zapisz({ '.oxlintrc.json': await konfiguracja({ 'id-length': 'error' }) });
    expect((await repo.lint()).kod).toBe(1);
    expect((await repo.zapiszDlug()).kod).toBe(0);
    expect((await repo.lint()).kod).toBe(0);
    await repo.zapisz({ [STARY]: '// powód\nexport const a = 1; // drugi\n' });
    expect((await repo.zapiszDlug()).kod).toBe(1);
  });
});

describe.concurrent('reguły stylu mają ten sam dług co reszta', () => {
  const STYL = 'aplikacja/web/src/a.css';

  const ZLY_STYL = '.a { margin: 3px; }\n';

  it('nowe zakładają dług, a gdy są już w podstawie, ten dług nie rośnie', async ({ expect }) => {
    const repo = await repoZDlugiem({ [STARY]: CZYSTY });

    await repo.zapisz({ [REGULY_POZA_OXLINTEM[0]]: `export const ODSTEP = '${ODSTEP}';\n`, [STYL]: ZLY_STYL });
    expect((await repo.zapiszDlug()).kod).toBe(0);
    const zRegulami = await repo.commit();

    expect((await repo.lint(zRegulami)).kod).toBe(0);
    await repo.zapisz({ [STYL]: `${ZLY_STYL}${ZLY_STYL}` });
    expect((await repo.lint(zRegulami)).wyjscie).toContain(`${ODSTEP}, jest 2, wolno 1`);
    await repo.zapisz({ [DLUG]: JSON.stringify({ [STYL]: { [ODSTEP]: 2 } }) });
    expect((await repo.lint(zRegulami)).wyjscie).toContain('zapisano 2, a wcześniej było 1');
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

      await repo.dajBiblioteki();
      await repo.zapisz({ [plik]: tresc });

      const { kod, wyjscie } = await repo.lint();

      expect(kod, wyjscie).toBe(0);
    });
  }
});
