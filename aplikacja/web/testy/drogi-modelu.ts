import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

import { odczytajJson } from '@strzemie/silnik/granica';
import { expect, vi } from 'vitest';
import { z } from 'zod';

import { NAJDLUZSZA_CISZA_MS } from '../src/stan/wykonawcy.ts';
import { naEkranie } from './zamontowany-hak.ts';

const MODEL = new URL('../../../.agents/skills/verify-obliczenia/model/', import.meta.url);

const AKCJE = [
  'Zmieniasz', 'Odchodzisz', 'PrzychodziKawalek', 'WatekUstepuje', 'PrzychodziCalosc', 'PrzychodziPorcja', 'WatekMilknie', 'LiczenieSieWywraca', 'KodSieNiePobiera', 'MijaCisza', 'MijaCzas',
] as const;

const zDrogi = z.strictObject({ model: z.string(), akcje: z.array(z.tuple([z.enum(AKCJE), z.number()])), stany: z.array(z.string()), miejsca: z.record(z.string(), z.array(z.string())) });

const plik = (nazwa: string): string => readFileSync(new URL(nazwa, MODEL), 'utf8');

function wczytaj(): z.infer<typeof zDrogi> {
  const odczytane = odczytajJson(zDrogi, plik('drogi.json'));

  if (!odczytane.ok) throw new Error(odczytane.powod);

  const zModelu = createHash('sha256').update(plik('Obliczenia.tla') + plik('Obliczenia-drogi.cfg')).digest('hex');

  if (odczytane.dane.model !== zModelu) throw new Error('Drogi są sprzed zmiany modelu. Uruchom: node .agents/skills/verify-obliczenia/drogi.mjs');

  return odczytane.dane;
}

export type Swiat = Partial<Record<(typeof AKCJE)[number], (numer: number) => Promise<void> | void>> & {
  readonly widac: () => string;
  readonly posprzataj: () => Promise<void> | void;
};

const CISZA = {
  WatekMilknie: () => undefined,
  MijaCisza: () => naEkranie(() => void vi.advanceTimersByTime(NAJDLUZSZA_CISZA_MS)),
};

export async function przejdzDrogi(miejsce: string, nowySwiat: () => Promise<Swiat> | Swiat): Promise<void> {
  const { akcje, stany, miejsca } = wczytaj();
  const drogi = miejsca[miejsce] ?? [];

  expect(drogi.length).toBeGreaterThan(0);
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

  for (const droga of drogi) {
    const swiat: Swiat = { ...CISZA, ...await nowySwiat() };
    const przeszlo: string[] = [];

    for (const krok of droga.split(' ')) {
      const [nrAkcji, nrStanu] = krok.split(':').map(Number);
      const [nazwa, numer] = akcje[nrAkcji ?? -1] ?? expect.fail(`nie ma akcji ${krok}`);
      const wykonaj = swiat[nazwa] ?? expect.fail(`${miejsce} nie zna kroku ${nazwa}`);
      await wykonaj(numer);
      przeszlo.push(`${nazwa} ${numer} => ${stany[nrStanu ?? -1]}`);

      expect(swiat.widac(), przeszlo.join('\n')).toBe(stany[nrStanu ?? -1]);
    }

    await swiat.posprzataj();
    vi.clearAllTimers();
  }
}

export const opisStanu = (pytanie: number | null, ekran: string, wWatku: string): string => `${pytanie ?? '-'} | ${ekran} | ${wWatku}`;

export function numerPytania<T>(pytania: ReadonlyMap<number, T>, szukane: T): number {
  for (const [numer, pytanie] of pytania) {
    if (pytanie === szukane) return numer;
  }

  return expect.fail('wynik nie jest z żadnego pytania');
}

export const pytanieNr = <T>(pytania: ReadonlyMap<number, T>, numer: number): T => pytania.get(numer) ?? expect.fail(`nie ma pytania ${numer}`);

export const ponumerowane = <T>(zrob: (numer: number) => T): ReadonlyMap<number, T> => new Map([1, 2, 3].map((numer) => [numer, zrob(numer)]));
