import { expect, it } from 'vitest';

import { brakiUmiejetnosci } from '../modele/umiejetnosc.ts';

const opis = { obietnice: { NicNieGinie: 'Zmiana zawsze gdzieś jest.' }, kod: { 'aplikacja/web/src/api/zapis.ts': ['zapisz'] } } satisfies Parameters<typeof brakiUmiejetnosci>[0]['opis'];

const DOBRA = `## Obietnice
\`NicNieGinie\`: praca nie ginie.
## Uruchomienie
\`npm run modele -- zapis\`, wynik czytaj przez \`/statechart\`.
## Czy Twoja zmiana tego dotyczy
zapis.ts. Po większych zmianach: \`/maintain-formal-verification-skill\`.
## Gdy obietnica pada
Odtwórz drogę na prawdziwym kodzie.
## Czego model nie obejmuje
Usuwania.
`;

const braki = (tresc: string, wszystkiePliki = tresc): string[] => brakiUmiejetnosci({ tresc, wszystkiePliki, opis });

it('pełna umiejętność przechodzi', () => {
  expect(braki(DOBRA)).toEqual([]);
});

it.each([
  ['## Obietnice', /„Obietnice”/u],
  ['## Uruchomienie', /„Uruchomienie”/u],
  ['## Czy Twoja zmiana tego dotyczy', /tabelą kodu/u],
  ['## Gdy obietnica pada', /błędu modelu/u],
  ['## Czego model nie obejmuje', /nie obejmuje/u],
  ['`NicNieGinie`', /NicNieGinie/u],
  ['zapis.ts', /zapis\.ts/u],
  ['`npm run modele -- zapis`', /npm run modele/u],
  ['/statechart', /\/statechart/u],
  ['/maintain-formal-verification-skill', /maintain/u],
])('bez „%s” nie przechodzi', (kawalek, zdanie) => {
  expect(braki(DOBRA.replaceAll(kawalek, ''))).toEqual([expect.stringMatching(zdanie)]);
});

it('kopia cudzych poleceń nie przechodzi, także w pliku obok', () => {
  expect(braki(DOBRA, `${DOBRA}\nsh scripts/statechart Zapis.tla --view widok.mjs`)).toEqual([expect.stringMatching(/Kopiuje/u)]);
});
