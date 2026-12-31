import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { availableParallelism, tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as odczekaj } from 'node:timers/promises';

import { expect, test } from '@playwright/test';

import { katalogProgramu, plikProgramu } from '../paczka.ts';
import { poprosOKoniecJakKrzyzyk, srodowiskoJakPoDwukliku } from '../uruchom.ts';

const NAJDLUZEJ_MS = 30_000;

const PRZERWA_CZLOWIEKA_MS = 3000;

const uruchomione: ChildProcess[] = [];

test.skip(!process.env['CI'], 'Zajmuje cały procesor i pokazuje okna.');

function dwuklik(dom: string) {
  const program = spawn(plikProgramu(katalogProgramu()), [], {
    env: { ...srodowiskoJakPoDwukliku(), HOME: dom, USERPROFILE: dom, STRZEMIE_DANE: join(dom, 'dane'), STRZEMIE_DZIENNIK: '1' },
    stdio: ['ignore', 'ignore', 'pipe'],
  });

  let dziennik = '';

  program.stderr.setEncoding('utf8').on('data', (kawalek: string) => {
    dziennik += kawalek;
  });

  uruchomione.push(program);

  return { program, dziennik: () => dziennik };
}

test.beforeAll(() => {
  uruchomione.push(...Array.from({ length: availableParallelism() * 2 }, () => spawn(process.execPath, ['-e', 'for (;;);'], { stdio: 'ignore' })));
});

test.afterAll(() => {
  for (const proces of uruchomione) {
    proces.kill('SIGKILL');
  }
});

test('przy zajętym procesorze okno się pokazuje, a chwilę po zamknięciu program otwiera się ponownie', async () => {
  const dom = await mkdtemp(join(tmpdir(), 'strzemie-zajety-'));

  for (let raz = 1; raz <= 4; raz += 1) {
    await test.step(`uruchomienie ${raz}`, async () => {
      const { program, dziennik } = dwuklik(dom);

      await expect.poll(dziennik, { timeout: NAJDLUZEJ_MS }).toContain('strona słucha');
      await expect.poll(dziennik, { timeout: NAJDLUZEJ_MS }).toContain('okno pokazane');
      poprosOKoniecJakKrzyzyk(program);
      await expect.poll(dziennik, { timeout: NAJDLUZEJ_MS }).toContain('koniec programu');
      await odczekaj(PRZERWA_CZLOWIEKA_MS);
    });
  }

  await rm(dom, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }).catch(() => {});
});
