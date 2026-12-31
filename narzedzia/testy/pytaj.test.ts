import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { beforeEach, expect, it } from 'vitest';

import { przebiegCommita, type PrzebiegZListy } from '../ci/lista-przebiegow.ts';
import { LimitWyczerpany, pytajacy } from '../ci/pytaj.ts';

const BEZ_LIMITU = ['HTTP/2.0 403 Forbidden', 'Access-Control-Expose-Headers: ETag, X-RateLimit-Reset', 'X-Ratelimit-Remaining: 0', 'X-Ratelimit-Reset: 900', '', '{"message":"API rate limit exceeded"}'].join('\r\n');

const NIEZMIENIONE = 'HTTP/2.0 304 Not Modified\r\nEtag: "a"\r\n\r\n';

const odpowiedz = (tresc: string): string => `HTTP/2.0 200 OK\r\nEtag: W/"a"\r\nX-Ratelimit-Remaining: 4000\r\n\r\n${tresc}`;

let zegar = 0;

let wyslane: { readonly sciezka: string; readonly etag: string | undefined }[] = [];

let github = odpowiedz('{}');

let katalog = '';

const agent = (): ReturnType<typeof pytajacy> =>
  pytajacy({
    katalog,
    teraz: () => zegar,
    wyslij: (sciezka, etag) => {
      wyslane.push({ sciezka, etag });

      return Promise.resolve(github);
    },
  });

beforeEach(() => {
  zegar = 0;
  wyslane = [];
  github = odpowiedz('{"status":"queued"}\n\n');
  katalog = mkdtempSync(join(tmpdir(), 'pytaj-'));
});

it('dwudziestu agentów pyta o to samo naraz, a do GitHuba idzie jedno pytanie', async () => {
  for (let nr = 0; nr < 20; nr++) expect(await agent()('runs/1')).toBe('{"status":"queued"}\n\n');
  expect(wyslane).toHaveLength(1);
});

it('po chwili pyta z odciskiem poprzedniej odpowiedzi, więc niezmieniony przebieg nie zużywa limitu', async () => {
  await agent()('runs/1');
  zegar = 6000;
  github = NIEZMIENIONE;
  expect(await agent()('runs/1')).toBe('{"status":"queued"}\n\n');
  expect(wyslane.map(({ etag }) => etag)).toEqual([undefined, 'W/"a"']);
});

it('po wyczerpaniu limitu nikt nie pyta, dopóki GitHub go nie odnowi', async () => {
  github = BEZ_LIMITU;
  await expect(agent()('runs/1')).rejects.toThrow(LimitWyczerpany);
  zegar = 899_000;
  await expect(agent()('runs/2')).rejects.toMatchObject({ doKiedy: 900_000 });
  expect(wyslane).toHaveLength(1);
  zegar = 900_000;
  github = odpowiedz('{}');
  expect(await agent()('runs/2')).toBe('{}');
});

it('inna odmowa mówi, o co pytano i co odpowiedział GitHub', async () => {
  github = 'HTTP/2.0 404 Not Found\r\n\r\n{"message":"Not Found"}';
  await expect(agent()('runs/7')).rejects.toThrow(/404 na runs\/7.*Not Found/u);
});

it('gdy jeden agent właśnie odświeża odpowiedź, reszta bierze poprzednią, zamiast pytać razem z nim', async () => {
  await agent()('runs/1');
  zegar = 60_000;
  github = odpowiedz('{"status":"completed"}');
  const naraz = await Promise.all(Array.from({ length: 20 }, () => agent()('runs/1')));
  expect(wyslane).toHaveLength(2);
  expect(naraz.filter((tresc) => tresc.includes('completed'))).toHaveLength(1);
  expect(await agent()('runs/1')).toContain('completed');
});

const przebieg = (nr: number) => ({ id: nr, status: 'completed', html_url: `https://example.com/${nr}`, path: '.github/workflows/zdalnie.yml', head_sha: `sha${nr}`, head_branch: `zdalnie/${nr}` }) satisfies PrzebiegZListy;

it('dwudziestu agentów czeka na dwadzieścia przebiegów, a do GitHuba idzie jedno pytanie o wspólną listę', async () => {
  github = odpowiedz(JSON.stringify({ workflow_runs: Array.from({ length: 20 }, (_, nr) => przebieg(nr)) }));

  for (let nr = 0; nr < 20; nr++) expect(await przebiegCommita({ sha: `sha${nr}`, plik: '.github/workflows/zdalnie.yml' }, agent())).toMatchObject({ id: nr });
  expect(wyslane).toHaveLength(1);
});
