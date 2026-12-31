import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { odczytajJson } from '@strzemie/silnik/granica';
import { expect } from 'vitest';
import { z } from 'zod';

import {
  ciagnij, ekran, filmDobiegaKonca, mija5Sekund, narysuj, probaSieWywraca, ogladajOdNowa, otworz, pokazOdRazu, przejdz, przychodzi, pusc, watekUstepuje, wskaz, wybierzWejscie, zacznijOdNowa,
  zgadnij, zmien, type NazwaWejscia,
} from './pekanie-program.ts';

export const MODEL = join(import.meta.dirname, '../../../.agents/skills/verify-pekanie/model');

export const PORADA = 'Model się zmienił, a drogi są stare. Uruchom: node .agents/skills/verify-pekanie/model/drogi.mjs';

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
  ['AwariaObliczen', probaSieWywraca],
  ['WatekUstepuje', watekUstepuje],
]);

export function wczytajDrogi(): z.infer<typeof zDrogi> {
  const odczyt = odczytajJson(zDrogi, readFileSync(join(MODEL, 'drogi.json'), 'utf8'));

  if (!odczyt.ok) throw new Error(odczyt.powod);

  return odczyt.dane;
}

function naEkranie(): string {
  const e = ekran();
  narysuj();

  return [
    e.belka, e.gest ? 'ciagnie' : '-', e.gdzie, e.bezPytan ? 'bezPytan' : '-', e.stan, e.mowiZeNiesie ? 'niesie' : '-', e.wynik ?? '-', e.wybor ?? '-',
    e.film ? `${e.film.belka}:${e.film.koniec ? 'koniec' : 'film'}` : (e.dlaczegoBezFilmu ?? '-'), e.moznaZgadywac ? 'zgadnij' : '-', e.liczy ? `${e.liczy.co}:${e.liczy.belka}${e.liczy.ustepuje ? ':ustepuje' : ''}` : '-',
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

const OTWIERA_OD_NOWA = /^(?:Otworz|WrocDoTamtej) /u;

const coWiadomoPrzed = (stan: string): string => stan.split(' ')[4] ?? '';

function rodzajeKrokow([start = -1, ...kroki]: readonly number[], { akcje, stany }: Zapis): string[] {
  const rodzaje: string[] = [];

  for (let i = 0, stan = start; i < kroki.length; stan = kroki[i + 1] ?? -1, i += 2) rodzaje.push(`${coWiadomoPrzed(stany[stan] ?? '')}: ${akcje[kroki[i] ?? -1] ?? ''}`);

  return rodzaje;
}

function najdluzszeZKazdymRodzajemKroku(drogi: readonly (readonly number[])[], zapis: Zapis): readonly (readonly number[])[] {
  const przeszle = new Set<string>();

  return drogi.toSorted((a, b) => b.length - a.length).filter((droga) => {
    const nowe = rodzajeKrokow(droga, zapis).filter((rodzaj) => !przeszle.has(rodzaj));

    for (const rodzaj of nowe) przeszle.add(rodzaj);

    return nowe.length > 0;
  });
}

export async function sprawdzWszystkieDrogi(): Promise<void> {
  await wybierzWejscie('belka');
  const { drogi, ...zapis } = wczytajDrogi();
  const rozjazdy = drogi.flatMap((droga) => rozjazd(droga, zapis) ?? []);

  expect(drogi.length).toBeGreaterThan(100);
  expect(rozjazdy.toSorted((a, b) => a.length - b.length).slice(0, 3)).toEqual([]);
}

export async function sprawdzKazdyRodzajKroku(wejscie: NazwaWejscia): Promise<void> {
  await wybierzWejscie(wejscie);
  const { drogi, ...zapis } = wczytajDrogi();
  const bezOtwierania = drogi.filter((droga) => !rodzajeKrokow(droga, zapis).some((rodzaj) => OTWIERA_OD_NOWA.test(rodzaj.split(': ')[1] ?? '')));
  const wybrane = najdluzszeZKazdymRodzajemKroku(bezOtwierania, zapis);
  const rozjazdy = wybrane.flatMap((droga) => rozjazd(droga, zapis) ?? []);

  expect(wybrane.length).toBeGreaterThan(40);
  expect(rozjazdy.toSorted((a, b) => a.length - b.length).slice(0, 3)).toEqual([]);
}
