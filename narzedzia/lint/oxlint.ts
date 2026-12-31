import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join, resolve } from 'node:path';

import { JADRA, wolnoWJadrze } from './jadra.ts';
import type { Uwaga } from './reszta.ts';

interface Diagnoza {
  readonly message: string;
  readonly code?: string;
  readonly filename: string;
  readonly labels: readonly { readonly span: { readonly line: number; readonly offset: number; readonly length: number } }[];
}

interface WynikOxlinta {
  readonly number_of_files: number;
  readonly diagnostics: readonly Diagnoza[];
}

interface Konfiguracja {
  readonly ignorePatterns?: readonly string[];
  readonly jsPlugins?: readonly { readonly name: string; readonly specifier: string }[];
}

export const KONFIGURACJA = '.oxlintrc.json';

export const BLAD_OXLINTA = 'oxlint/blad';

const PROGRAM = resolve(import.meta.dirname, '../../node_modules/.bin/oxlint');

const LIMIT_WYJSCIA = 2 ** 29;

const ZE_SPRAWDZANIEM_TYPOW_OBOK = { ...process.env, PATH: [dirname(PROGRAM), process.env['PATH']].join(delimiter) };

function uruchom(argumenty: readonly string[]): string {
  const { stdout, stderr, error } = spawnSync(PROGRAM, argumenty, { encoding: 'utf8', maxBuffer: LIMIT_WYJSCIA, env: ZE_SPRAWDZANIEM_TYPOW_OBOK });

  if (error !== undefined || !stdout.startsWith('{')) {
    throw new Error(`Oxlint nie dał wyniku: ${error?.message ?? ''}${stdout}${stderr}`);
  }

  return stdout;
}

function nazwaReguly(kod: string | undefined): string {
  const [, wtyczka, regula] = /^([^()]+)\((.+)\)$/u.exec(kod ?? '') ?? [];

  if (wtyczka === undefined || regula === undefined) {
    return BLAD_OXLINTA;
  }

  return wtyczka === 'eslint' ? regula : `${wtyczka}/${regula}`;
}

function wartoscUwagi(regula: string, tresc: string): number {
  if (regula !== 'max-lines') {
    return 1;
  }

  const liczbaWierszy = Number(/\((\d+)\)/u.exec(tresc)?.[1]);

  if (Number.isNaN(liczbaWierszy)) {
    throw new Error(`Uwaga max-lines nie podaje liczby wierszy: ${tresc}`);
  }

  return liczbaWierszy;
}

const ELEMENT_BEZ_SPRAWDZENIA = 'typescript/no-non-null-assertion';

function fragment({ filename, labels }: Diagnoza): string {
  const { offset, length } = labels[0]?.span ?? { offset: 0, length: 0 };

  return readFileSync(filename).subarray(offset, offset + length).toString('utf8');
}

const maZgodeJadra = (diagnoza: Diagnoza): boolean =>
  JADRA.length > 0 && nazwaReguly(diagnoza.code) === ELEMENT_BEZ_SPRAWDZENIA && wolnoWJadrze(JADRA, diagnoza.filename, fragment(diagnoza));

export function sprawdzOxlintem(pliki: readonly string[]): Uwaga[] {
  if (pliki.length === 0) {
    return [];
  }

  const wynik: WynikOxlinta = JSON.parse(
    uruchom(['--type-aware', '--config', KONFIGURACJA, '--disable-nested-config', '--no-ignore=vcs,cli', '--format', 'json', ...pliki]),
  );

  if (wynik.number_of_files !== pliki.length) {
    throw new Error(`Oxlint sprawdził ${wynik.number_of_files} plików z ${pliki.length}. Reszta jest gdzieś wyłączona.`);
  }

  return wynik.diagnostics.flatMap((diagnoza) => {
    if (maZgodeJadra(diagnoza)) return [];
    const { code, filename, labels, message } = diagnoza;
    const regula = nazwaReguly(code);

    return [{ plik: filename, linia: labels[0]?.span.line ?? 1, regula, powod: message, wartosc: wartoscUwagi(regula, message) }];
  });
}

export function wylaczoneKatalogi(): string[] {
  const { ignorePatterns = [] }: Konfiguracja = JSON.parse(readFileSync(KONFIGURACJA, 'utf8'));

  return ignorePatterns.map((wzor) => {
    if (!/^[^*]+\/\*\*$/u.test(wzor)) {
      throw new Error(`Wpis „${wzor}” w ignorePatterns musi być całym katalogiem, na przykład „katalog/**”.`);
    }

    return wzor.slice(0, -2);
  });
}

export function wlaczoneReguly(tekstKonfiguracji: string): ReadonlySet<string> {
  const konfiguracja: Konfiguracja = JSON.parse(tekstKonfiguracji);

  const katalog = mkdtempSync(join(tmpdir(), 'strzemie-lint-'));

  const plik = join(katalog, 'konfiguracja.json');

  try {
    writeFileSync(
      plik,
      JSON.stringify({
        ...konfiguracja,
        jsPlugins: (konfiguracja.jsPlugins ?? []).map(({ name, specifier }) => ({ name, specifier: resolve(specifier) })),
      }),
    );

    const { rules }: { readonly rules: { readonly [regula: string]: string | readonly [string] } } = JSON.parse(uruchom(['--type-aware', '--config', plik, '--print-config']));

    return new Set(Object.entries(rules).flatMap(([regula, poziom]) => ([poziom].flat()[0] === 'allow' ? [] : [regula])));
  } finally {
    rmSync(katalog, { recursive: true });
  }
}
