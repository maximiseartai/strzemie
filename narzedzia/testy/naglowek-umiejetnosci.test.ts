import { expect, it } from 'vitest';

import { NAGLOWEK_UMIEJETNOSCI, sprawdzNaglowekUmiejetnosci } from '../lint/naglowek-umiejetnosci.ts';

const PLIK = '.agents/skills/zasady/SKILL.md';

const zOpisem = (opis: string, nazwa = 'zasady'): string => `---\nname: ${nazwa}\ndescription: ${opis}\n---\n\n# Zasady\n`;

it.each([
  ['dwukropek w opisie', zOpisem('Spory w programie: rachunek i ekran.')],
  ['brak nagłówka', '# Zasady\n'],
  ['pusty opis', zOpisem('')],
  ['nazwa inna niż katalog', zOpisem('Jak rozstrzygać spory.', 'inne')],
])('zatrzymuje: %s', (_nazwa, tresc) => {
  expect(sprawdzNaglowekUmiejetnosci(PLIK, () => tresc)).toMatchObject([{ plik: PLIK, regula: NAGLOWEK_UMIEJETNOSCI }]);
});

it('przepuszcza poprawny nagłówek i nie zagląda do innych plików', () => {
  expect(sprawdzNaglowekUmiejetnosci(PLIK, () => zOpisem('"Spory: rachunek i ekran."'))).toEqual([]);
  expect(sprawdzNaglowekUmiejetnosci('docs/AGENT.md', () => 'bez nagłówka')).toEqual([]);
});
