import { readFile } from 'node:fs/promises';

import { afterAll, describe, it } from 'vitest';
import { z } from 'zod';

import { odczytajJson } from '../../pakiety/silnik/src/granica.ts';
import { REGULY } from '../oxlint/repo/index.ts';

import { partieBezPowtorzonychPlikow, sprawdzRazem } from './partie-zlych-plikow.ts';
import { posprzataj } from './proba-repo.ts';

afterAll(posprzataj);

describe('dobry kod nie dostaje uwag tej reguły', () => {
  const dobre = Object.entries(REGULY).flatMap(([id, { dobre: przyklady = [] }]) => przyklady.map((przyklad) => ({ ...przyklad, regula: `repo/${id}` })));

  for (const partia of partieBezPowtorzonychPlikow(dobre.map(({ regula, ...przyklad }) => ({ ...przyklad, powod: regula })))) {
    const sprawdzona = sprawdzRazem(partia);

    for (const { nazwa, plik, powod } of partia) {
      it(`${powod}: ${nazwa}`, async ({ expect }) => {
        expect((await sprawdzona()).lint.wyjscie).not.toContain(`${plik}: ${powod}`);
      });
    }
  }
});

describe('każda reguła z narzedzia/oxlint/repo/reguly', () => {
  for (const [nazwa, { zle }] of Object.entries(REGULY)) {
    it(`${nazwa} jest włączona i ma przykład złego kodu`, async ({ expect }) => {
      const konfiguracja = odczytajJson(z.object({ rules: z.record(z.string(), z.json()) }), await readFile(new URL('../../.oxlintrc.json', import.meta.url), 'utf8'));

      expect(konfiguracja).toHaveProperty(['dane', 'rules', `repo/${nazwa}`], 'error');
      expect(zle.length).toBeGreaterThan(0);
    });
  }
});
