import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { odczytajJson } from '@strzemie/silnik/granica';
import { expect, it } from 'vitest';
import { z } from 'zod';

import {
  ciagnij, ekran, filmDobiegaKonca, mija5Sekund, obliczeniaSieWykladaja, ogladajOdNowa, otworz, pokazOdRazu, przejdz, przychodzi, pusc, wskaz, zacznijOdNowa,
  ZA_CIENKA, ZDANIE_O, zgadnij, zmien,
} from './pekanie-program.ts';

const MODEL = join(import.meta.dirname, '../../../.agents/skills/verify-pekanie/model');

const PORADA = 'Model się zmienił, a drogi są stare. Uruchom: node .agents/skills/verify-pekanie/model/drogi.mjs';

const zDrogi = z.strictObject({ model: z.string(), akcje: z.array(z.string()), stany: z.array(z.string()), drogi: z.array(z.array(z.number().int().nonnegative())) });

const zNazwa = z.enum(['mocna', 'slaba', 'krucha']);

const zMiejsce = z.enum(['belka', 'panel', 'inny']);

const KROKI = new Map<string, (czego: string | undefined) => void>([
  ['Zmien', (b) => zmien(zNazwa.parse(b))],
  ['Otworz', (b) => otworz(zNazwa.parse(b))],
  ['WrocDoTamtej', (b) => otworz(zNazwa.parse(b))],
  ['Ciagnij', (b) => ciagnij(zNazwa.parse(b))],
  ['Przejdz', (m) => przejdz(zMiejsce.parse(m))],
  ['Pusc', pusc],
  ['Wskaz', wskaz],
  ['PokazOdRazu', pokazOdRazu],
  ['Zgadnij', zgadnij],
  ['FilmDobiegaKonca', filmDobiegaKonca],
  ['OgladaOdNowa', ogladajOdNowa],
  ['PrzychodziProba', () => przychodzi('proba')],
  ['PrzychodziRuch', () => przychodzi('ruch')],
  ['PrzychodziNosnosc', () => przychodzi('nosnosc')],
  ['RuchPrzerwany', mija5Sekund],
  ['AwariaObliczen', obliczeniaSieWykladaja],
]);

function wczytajDrogi(): z.infer<typeof zDrogi> {
  const odczyt = odczytajJson(zDrogi, readFileSync(join(MODEL, 'drogi.json'), 'utf8'));

  if (!odczyt.ok) throw new Error(odczyt.powod);

  return odczyt.dane;
}

const oKim = (zdanie: string): string => (zdanie === ZA_CIENKA ? 'zaCienka' : (zNazwa.options.find((n) => ZDANIE_O[n] === zdanie) ?? '?'));

function naEkranie(): string {
  const e = ekran();

  return [
    e.belka, e.gest ? 'ciagnie' : '-', e.gdzie, e.bezPytan ? 'bezPytan' : '-', e.pytanie ? 'pytanie' : '-', e.film ? `${e.film.belka}:${e.film.koniec ? 'koniec' : 'film'}` : '-',
    e.zdanie === null ? '-' : oKim(e.zdanie), e.wybor ?? '-', e.wynik ?? '-', e.liczy ? `${e.liczy.co}:${e.liczy.belka}` : '-',
  ].join(' ');
}

function zrob(akcja: string): void {
  const [nazwa = '', czego] = akcja.split(' ');
  const krok = KROKI.get(nazwa);

  if (!krok) throw new Error(`Test nie umie zrobić kroku „${nazwa}”.`);
  krok(czego);
}

interface Zapis {
  readonly akcje: readonly string[];
  readonly stany: readonly string[];
}

function rozjazd([start = -1, ...kroki]: readonly number[], { akcje, stany }: Zapis): string | null {
  const przeszlo: string[] = [];

  const porownaj = (nrStanu: number | undefined): string | null => {
    const [wModelu, wProgramie] = [stany[nrStanu ?? -1] ?? 'brak stanu', naEkranie()];

    return wModelu === wProgramie ? null : `${przeszlo.join(', ')}\n  model:   ${wModelu}\n  program: ${wProgramie}`;
  };

  zacznijOdNowa(zNazwa.parse(stany[start]?.split(' ')[0]));

  for (let i = 0; i < kroki.length; i += 2) {
    const zle = porownaj(i === 0 ? start : kroki[i - 1]);

    if (zle !== null) return zle;
    const akcja = akcje[kroki[i] ?? -1] ?? 'brak kroku';
    przeszlo.push(akcja);
    zrob(akcja);
  }

  return porownaj(kroki.at(-1));
}

it('drogi pochodzą z dzisiejszego modelu', () => {
  expect(wczytajDrogi().model, PORADA).toBe(createHash('sha256').update(readFileSync(join(MODEL, 'Pekanie.tla'))).digest('hex'));
});

it('program po każdym kroku pokazuje to samo co model', () => {
  const { drogi, ...zapis } = wczytajDrogi();
  const rozjazdy = drogi.flatMap((droga) => rozjazd(droga, zapis) ?? []);

  expect(drogi.length).toBeGreaterThan(100);
  expect(rozjazdy.toSorted((a, b) => a.length - b.length).slice(0, 3)).toEqual([]);
});
