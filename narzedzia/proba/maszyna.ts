import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripVTControlCharacters } from 'node:util';

import { PLIK_PLANU, PLIK_WYNIKU, type JednaProba, type PlanProby, type WynikMaszyny } from './plan.ts';

interface Zestaw {
  readonly title: string;
  readonly specs?: readonly {
    readonly title: string;
    readonly tests: readonly {
      readonly results: readonly {
        readonly status: string;
        readonly errors: readonly { readonly message?: string }[];
        readonly attachments: readonly { readonly name: string; readonly body?: string }[];
      }[];
    }[];
  }[];
  readonly suites?: readonly Zestaw[];
}

const RAPORT = 'test-results/raport.json';

const nr = Number(process.argv[2]);

const { test, projekt, powtorzen }: PlanProby = JSON.parse(readFileSync(PLIK_PLANU, 'utf8'));

function probyZestawu({ title, specs = [], suites = [] }: Zestaw, nad: readonly string[] = []): JednaProba[] {
  const sciezka = [...nad, title];

  return [
    ...specs.flatMap((spec) =>
      spec.tests.flatMap(({ results }) =>
        results.map(({ status, errors, attachments }): JednaProba => {
          const zdarzenia = attachments.find(({ name }) => name === 'zdarzenia')?.body ?? '';

          return {
            nazwa: [...sciezka, spec.title].join(' › '),
            wynik: status === 'passed' ? 'przeszła' : status === 'skipped' ? 'pominięta' : 'padła',
            bledy: errors.map(({ message = '' }) => stripVTControlCharacters(message)),
            zdarzenia: status === 'passed' ? '' : Buffer.from(zdarzenia, 'base64').toString('utf8'),
          };
        }),
      ),
    ),
    ...suites.flatMap((zestaw) => probyZestawu(zestaw, sciezka)),
  ];
}

const { status } = spawnSync(
  join(import.meta.dirname, '../../node_modules/.bin/playwright'),
  ['test', test, `--project=${projekt}`, `--repeat-each=${powtorzen[nr - 1] ?? 0}`, '--workers=2', '--retries=0', '--reporter=list,json'],
  { stdio: 'inherit', env: { ...process.env, ZDARZENIA: '1', PLAYWRIGHT_JSON_OUTPUT_NAME: RAPORT } },
);

const { suites }: { readonly suites: readonly Zestaw[] } = JSON.parse(readFileSync(RAPORT, 'utf8'));

const wynik: WynikMaszyny = { nr, proby: suites.flatMap((zestaw) => probyZestawu(zestaw)) };

writeFileSync(PLIK_WYNIKU, JSON.stringify(wynik));

process.exit(status ?? 1);
