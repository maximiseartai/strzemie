import { execFile, spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs, promisify } from 'node:util';

import { podzielE2e, PRZEGLADAREK_NARAZ, type CzasyE2e, type TestE2e } from './podzial-e2e.ts';

interface Zestaw {
  readonly title: string;
  readonly specs?: readonly { readonly title: string; readonly tests: readonly { readonly projectName: string }[] }[];
  readonly suites?: readonly Zestaw[];
}

const PLAYWRIGHT = join(import.meta.dirname, '../../node_modules/.bin/playwright');

const {
  positionals: [ktoraCzesc = '1/1'],
  values: { projekty },
} = parseArgs({ allowPositionals: true, options: { projekty: { type: 'string', default: 'chromium,telefon' } } });

const PROJEKTY = projekty.split(',');

const WYBOR_PROJEKTOW = PROJEKTY.map((projekt) => `--project=${projekt}`);

const [czesc = Number.NaN, ileCzesci = Number.NaN] = ktoraCzesc.split('/').map(Number);

if (!Number.isInteger(czesc) || !Number.isInteger(ileCzesci) || czesc < 1 || czesc > ileCzesci) {
  console.error('Użycie: node narzedzia/ci/e2e.ts [--projekty=webkit] część/ile, na przykład 3/12');
  process.exit(2);
}

function testyZestawu({ title, specs = [], suites = [] }: Zestaw, nad: readonly string[] = []): TestE2e[] {
  const sciezka = [...nad, title];

  return [
    ...specs.flatMap((spec) => spec.tests.map(({ projectName }) => ({ projekt: projectName, nazwa: [...sciezka, spec.title].join(' › ') }))),
    ...suites.flatMap((zestaw) => testyZestawu(zestaw, sciezka)),
  ];
}

async function wypiszTesty(...argumenty: readonly string[]): Promise<TestE2e[]> {
  const { stdout } = await promisify(execFile)(PLAYWRIGHT, ['test', '--list', '--reporter=json', ...WYBOR_PROJEKTOW, ...argumenty], { maxBuffer: 2 ** 28 });

  const { suites }: { readonly suites: readonly Zestaw[] } = JSON.parse(stdout);

  const testy = suites.flatMap((zestaw) => testyZestawu(zestaw));

  return PROJEKTY.flatMap((projekt) => testy.filter((test) => test.projekt === projekt));
}

function wiersze(testy: readonly TestE2e[]): string {
  return testy.map(({ projekt, nazwa }) => `[${projekt}] › ${nazwa}`).join('\n');
}

function teSame(jedne: readonly TestE2e[], drugie: readonly TestE2e[]): boolean {
  const [a, b] = [jedne, drugie].map((testy) => wiersze(testy).split('\n').toSorted().join('\n'));

  return a === b;
}

const czasy: CzasyE2e = JSON.parse(readFileSync(join(import.meta.dirname, 'czasy-e2e.json'), 'utf8'));

const wszystkie = await wypiszTesty();

const moje = podzielE2e(wszystkie, czasy, ileCzesci)[czesc - 1] ?? [];

const lista = join(mkdtempSync(join(tmpdir(), 'strzemie-e2e-')), 'testy.txt');

writeFileSync(lista, wiersze(moje));

console.log(`Część ${czesc} z ${ileCzesci}: ${moje.length} z ${wszystkie.length} testów.`);

const proces = spawn(PLAYWRIGHT, ['test', ...WYBOR_PROJEKTOW, '--forbid-only', `--test-list=${lista}`, `--workers=${PRZEGLADAREK_NARAZ}`], { stdio: 'inherit' });

const kodWyjscia = new Promise<number>((gotowe) => {
  proces.on('close', (kod) => {
    gotowe(kod ?? 1);
  });
});

if (moje.length === 0 || !teSame(await wypiszTesty(`--test-list=${lista}`), moje)) {
  proces.kill();

  throw new Error(`Playwright nie wybrał dokładnie tych ${moje.length} testów, które przypadły na część ${czesc}.`);
}

process.exit(await kodWyjscia);
