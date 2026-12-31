import { execFileSync } from 'node:child_process';

const KATALOGI_Z_MAGAZYNU = ['research/', 'eksperyment/'];

const DOZWOLONE_MD: ReadonlySet<string> = new Set([
  'AGENTS.md',
  'README.md',
  'docs/AGENT.md',
  'docs/ARCHITEKTURA-UKLADY.md',
  'docs/ARCHITEKTURA.md',
  'docs/INTERFEJS.md',
  'docs/KLIMAT.md',
  'docs/POWIERZCHNIE.md',
  'docs/PUBLIKACJA.md',
  'docs/PULPIT.md',
  'docs/ROZNICA.md',
  'docs/STOPA.md',
  'docs/STROP.md',
  'docs/ZADANIA.md',
  'narzedzia/oxlint/anti-slop/UPSTREAM.md',
  'narzedzia/oxlint/anti-slop/vendor/eslint-stylistic/UPSTREAM.md',
  'weryfikacja/README.md',
  'weryfikacja/klimat/README.md',
  'weryfikacja/od-zera/README.md',
  'weryfikacja/powierzchnie/README.md',
  'weryfikacja/slupy/README.md',
  'weryfikacja/uklady/README.md',
]);

export function wiedzaWRepo(pliki: readonly string[]): string[] {
  return pliki.flatMap((plik) => {
    if (KATALOGI_Z_MAGAZYNU.some((katalog) => plik.startsWith(katalog))) {
      return [`${plik}: badania i eksperyment leżą w magazynie wiedzy, a do repo trafia wniosek jako dane, typ albo test.`];
    }

    if (plik.toLowerCase().endsWith('.md') && !DOZWOLONE_MD.has(plik)) {
      return [`${plik}: nowy plik .md. Wyraź to kodem albo dopisz do istniejącego pliku w docs/. Listę trzyma narzedzia/lint/wiedza.ts.`];
    }

    return [];
  });
}

export function plikiRepo(): string[] {
  const opcje = ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--deduplicate'];

  const usuniete = new Set(execFileSync('git', ['ls-files', '-z', '--deleted'], { encoding: 'utf8' }).split('\0'));

  return execFileSync('git', opcje, { encoding: 'utf8', maxBuffer: 2 ** 28 })
    .split('\0')
    .filter((plik) => plik !== '' && !usuniete.has(plik));
}

if (import.meta.main) {
  const uwagi = wiedzaWRepo(plikiRepo());

  for (const uwaga of uwagi) {
    console.error(uwaga);
  }

  process.exitCode = uwagi.length > 0 ? 1 : 0;
}
