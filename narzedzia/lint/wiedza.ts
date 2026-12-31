import { WIEDZA, type Uwaga } from './reszta.ts';

const KATALOGI_Z_MAGAZYNU = ['research/', 'eksperyment/'];

const DOZWOLONE_MD: ReadonlySet<string> = new Set([
  '.agents/skills/design-principles/SKILL.md',
  '.agents/skills/empirical-research/SKILL.md',
  '.agents/skills/project-goals/SKILL.md',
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

export function wiedzaWRepo(pliki: readonly string[]): Uwaga[] {
  return pliki.flatMap((plik) => {
    const uwaga = { plik, linia: 1, regula: WIEDZA, wartosc: 1 };

    if (KATALOGI_Z_MAGAZYNU.some((katalog) => plik.startsWith(katalog))) {
      return [{ ...uwaga, powod: 'Badania i eksperyment leżą w magazynie wiedzy, a do repo trafia wniosek jako dane, typ albo test.' }];
    }

    if (plik.toLowerCase().endsWith('.md') && !DOZWOLONE_MD.has(plik)) {
      return [{ ...uwaga, powod: 'Nowy plik .md. Wyraź to kodem albo dopisz do istniejącego pliku w docs/. Listę trzyma narzedzia/lint/wiedza.ts.' }];
    }

    return [];
  });
}
