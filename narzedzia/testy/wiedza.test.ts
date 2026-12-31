import { expect, it } from 'vitest';

import { plikiRepo } from '../lint/pliki.ts';
import { wiedzaWRepo } from '../lint/wiedza.ts';

it.each(['research/29-nowe.md', 'research/dane/nowe.json', 'eksperyment/wersja-3/test.ts', 'docs/NOWY.md', 'NOTATKI.MD', 'pakiety/silnik/README.md'])('zatrzymuje %s', (plik) => {
  expect(wiedzaWRepo(['README.md', plik])).toMatchObject([{ plik, regula: 'repo/wiedza-poza-repo' }]);
});

it('przepuszcza całe dzisiejsze repo, a dane przy testach nie są wiedzą', () => {
  expect(plikiRepo().length).toBeGreaterThan(1000);
  expect(wiedzaWRepo([...plikiRepo(), 'pakiety/silnik/testy/dane/beton.json'])).toEqual([]);
});
