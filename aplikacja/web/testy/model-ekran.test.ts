import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { odczytajJson } from '@strzemie/silnik/granica';
import { jestAkcja, Program, type Akcja, type Widac } from './program-z-ekranem.ts';

const MODEL = new URL('../../../.agents/skills/verify-ekran/model/', import.meta.url);

const OD_NOWA = 'node .agents/skills/verify-ekran/model/drogi.mjs';

const zWidac = z.strictObject({
  dok: z.string(), strona: z.string(), widok: z.string(), pret: z.boolean(), slup: z.boolean(), stopa: z.boolean(), podjezdza: z.string(), kartki: z.enum(['brak', 'ukladaja', 'gotowe']), doZapisania: z.number(), pytanieO: z.string(), skutek: z.string(), wyszlo: z.array(z.string()),
});

const zAkcja = z.string().refine((a): a is Akcja => jestAkcja(a), 'Tego kroku modelu nie ma w program-z-ekranem.ts.');

const zDrogi = z.strictObject({
  model: z.string(),
  swiaty: z.array(z.strictObject({ swiat: z.string(), poczatek: zWidac, drogi: z.array(z.array(z.tuple([zAkcja, zWidac.partial()]))) })),
});

const WIDAC_TYLKO_W_MODELU = new Set(['rygiel oddal inny widok', 'slup oddal inne miejsce', 'stopa oddala inne miejsce', 'otwarty niewidoczny', 'podjazd zabral ekran']);

const wczytaj = (plik: string): string => readFileSync(new URL(plik, MODEL), 'utf8');

function wczytajDrogi(): z.output<typeof zDrogi> {
  const drogi = odczytajJson(zDrogi, wczytaj('drogi.json'));

  if (!drogi.ok) throw new Error(drogi.powod);

  return drogi.dane;
}

const { model, swiaty } = wczytajDrogi();

const bezSladuModelu = (w: Widac): Widac => (WIDAC_TYLKO_W_MODELU.has(w.skutek) ? { ...w, skutek: 'nic' } : w);

const program = new Program();

beforeAll(() => program.uruchom());

afterAll(() => program.zamknij());

beforeEach(() => program.odNowa());

it('drogi powstały z tego modelu, który leży obok', () => {
  const skrot = createHash('sha256').update(['Ekran.tla', ...swiaty.map((s) => s.swiat)].map(wczytaj).join('\n')).digest('hex').slice(0, 16);
  expect(model, `Model się zmienił. Zrób drogi od nowa: ${OD_NOWA}`).toBe(skrot);
});

describe.each(swiaty)('$swiat', ({ poczatek, drogi }) => {
  it.each(drogi.map((droga) => ({ droga, nazwa: droga.map(([akcja]) => akcja).join(' > ') })))('$nazwa', async ({ droga }) => {
    let wModelu: Widac = poczatek;
    expect(program.widac()).toEqual(poczatek);

    for (const [nr, [akcja, zmiany]] of droga.entries()) {
      wModelu = zWidac.parse({ ...wModelu, skutek: 'nic', wyszlo: [], ...zmiany });
      expect(await program.krok(akcja, wModelu), `krok ${nr + 1}: ${akcja}`).toEqual(bezSladuModelu(wModelu));
    }
  });
});
