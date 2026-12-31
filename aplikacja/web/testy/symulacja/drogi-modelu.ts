import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { zJson } from '@strzemie/edycja/json';
import { odczytajJson } from '@strzemie/silnik/granica';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { chwila } from './okno-zadania.ts';
import { Zajecia, zKrok, zWidac } from './zajecia.ts';

const MODEL = join(import.meta.dirname, '../../../../.agents/skills/verify-zadania/model');

export const plikModelu = (nazwa: string): string => readFileSync(join(MODEL, nazwa), 'utf8');

const zDrogi = z.object({
  model: z.string(),
  drogi: z.array(z.object({ zakres: z.string(), poczatek: zJson, kroki: z.array(z.looseObject({ krok: z.string(), zmiana: z.record(z.string(), zJson) })) })),
});

export function drogiModelu(): z.infer<typeof zDrogi> {
  const wczytane = odczytajJson(zDrogi, plikModelu('drogi.json'));

  if (!wczytane.ok) throw new Error(wczytane.powod);

  return wczytane.dane;
}

export function przejdzDrogi(zakres: string): void {
  const drogi = drogiModelu().drogi.filter((d) => d.zakres === zakres);

  describe(`zakres „${zakres}”: program po każdym kroku jest tam, gdzie model`, () => {
    beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] }); });

    afterEach(async () => {
      await chwila();
      vi.useRealTimers();
      vi.unstubAllGlobals();
    });

    it('model ma w tym zakresie drogi', () => { expect(drogi.length).toBeGreaterThan(3); });

    it.each(drogi.map((d, nr) => [nr + 1, d.kroki.map((k) => k.krok).join(' '), d] as const))('droga %i: %s', async (_nr, _kroki, { poczatek, kroki }) => {
      let widac = zWidac.parse(poczatek);
      const zajecia = await Zajecia.zacznij(widac.okna.length);
      expect(await zajecia.widac(zakres)).toEqual(widac);

      for (const [nr, surowy] of kroki.entries()) {
        const krok = zKrok.parse(surowy);
        widac = zWidac.parse({ ...widac, ...surowy.zmiana });
        await zajecia.zrob(krok);
        expect(await zajecia.widac(zakres), `krok ${nr + 1}: ${JSON.stringify(krok)}`).toEqual(widac);

        if (zakres === 'agent') expect((await zajecia.pytaAgent()).stan, `agent po kroku ${nr + 1}`).toBe(widac.okna[0] === null && widac.zZadania !== true ? 'migawka' : 'odmowa');
      }

      zajecia.zakoncz();
    });
  });
}
