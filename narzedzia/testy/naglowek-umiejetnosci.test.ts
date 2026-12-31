import { readFileSync } from 'node:fs';

import { expect, it } from 'vitest';

import { NAGLOWEK_UMIEJETNOSCI, sprawdzNaglowekUmiejetnosci } from '../lint/naglowek-umiejetnosci.ts';
import { umiejetnosciPozaOxlintem } from '../lint/pliki.ts';

const PLIK = '.agents/skills/zasady/SKILL.md';

const zOpisem = (opis: string, nazwa = 'zasady'): string => `---\nname: ${nazwa}\ndescription: ${opis}\n---\n\n# Zasady\n`;

it.each([
  ['dwukropek w opisie', zOpisem('Spory w programie: rachunek i ekran.')],
  ['brak nagłówka', '# Zasady\n'],
  ['pusty opis', zOpisem('')],
  ['nazwa inna niż katalog', zOpisem('Jak rozstrzygać spory.', 'inne')],
])('zatrzymuje: %s', (_nazwa, tresc) => {
  expect(sprawdzNaglowekUmiejetnosci(PLIK, tresc)).toMatchObject([{ plik: PLIK, regula: NAGLOWEK_UMIEJETNOSCI }]);
});

it('przepuszcza dwukropek w cudzysłowie', () => {
  expect(sprawdzNaglowekUmiejetnosci(PLIK, zOpisem('"Spory: rachunek i ekran."'))).toEqual([]);
});

it('widzi umiejętności repo, choć oxlint pomija ich katalog', () => {
  const umiejetnosci = umiejetnosciPozaOxlintem();
  expect(umiejetnosci).toContain('.agents/skills/design-principles/SKILL.md');
  expect(umiejetnosci.flatMap((plik) => sprawdzNaglowekUmiejetnosci(plik, readFileSync(plik, 'utf8')))).toEqual([]);
});
