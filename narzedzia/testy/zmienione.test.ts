import { afterAll, expect, it } from 'vitest';

import { trzebaSprawdzicWszystko } from '../lint/zmienione.ts';

import { posprzataj, repoZDlugiem } from './proba-repo.ts';
import { JEDEN_KOMENTARZ, NOWY, STARY } from './probne-pliki.ts';

afterAll(posprzataj);

it.each([['.oxlintrc.json'], ['narzedzia/oxlint/repo/reguly/nowa.ts'], ['narzedzia/lint/jadra.ts'], ['pakiety/silnik/tsconfig.json'], ['package-lock.json'], ['playwright.config.ts']])('zmiana w %s każe sprawdzić wszystko', (plik) => {
  expect(trzebaSprawdzicWszystko(['pakiety/silnik/src/a.ts', plik])).toBe(true);
});

it.each([['pakiety/silnik/src/a.ts'], ['narzedzia/lint/dlug.json'], ['aplikacja/web/src/styl/a.css']])('zmiana w %s nie zmienia wyniku innych plików', (plik) => {
  expect(trzebaSprawdzicWszystko([plik])).toBe(false);
});

it('hak zatrzymuje uwagę w zmienionym pliku, a nietknięty zostawia bramce', async () => {
  const repo = await repoZDlugiem({ [STARY]: JEDEN_KOMENTARZ });

  await repo.zapisz({ [NOWY]: JEDEN_KOMENTARZ });

  const hak = await repo.lintZmienionych();

  expect(hak.kod).toBe(1);
  expect(hak.wyjscie).toContain(`${NOWY}: repo/bez-komentarzy, jest 1, wolno 0`);
  await repo.usun(NOWY);
  expect(await repo.lintZmienionych()).toEqual({ kod: 0, wyjscie: expect.stringContaining('zmienionych plików 0') });
});
