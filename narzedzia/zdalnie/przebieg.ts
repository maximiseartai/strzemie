import { parse, stringify } from 'yaml';
import { z } from 'zod';

export const GALAZ = 'zdalnie/';

export const PLIK_PRZEBIEGU = '.github/workflows/zdalnie.yml';

const zZadanie = z.looseObject({ 'runs-on': z.string(), needs: z.unknown().optional(), if: z.unknown().optional() });

const zPrzebieg = z.looseObject({ jobs: z.record(z.string(), zZadanie) });

const TYLKO_DLA_MAIN = 'sprawdzony';

export const DOMYSLNE = ['testy', 'statyczne'];

export const zModelami = (zadania: readonly string[]): string[] => zadania.flatMap((zadanie) => (zadanie === 'statyczne' && !zadania.includes('modele') ? [zadanie, 'modele'] : [zadanie]));

export function przebiegNaZadanie(sprawdz: string, wybrane: readonly string[]): string {
  const { jobs, ...reszta } = zPrzebieg.parse(parse(sprawdz));
  const znane = Object.keys(jobs).filter((nazwa) => nazwa !== TYLKO_DLA_MAIN);
  const obce = wybrane.filter((nazwa) => !znane.includes(nazwa));

  if (obce.length > 0) throw new Error(`Nie ma zadań: ${obce.join(', ')}. Są: ${znane.join(', ')}.`);

  const zadania = Object.entries(jobs).flatMap(([nazwa, { needs: _czekaNaMain, if: _warunek, ...zadanie }]) => (wybrane.includes(nazwa) ? [[nazwa, { ...zadanie, 'continue-on-error': true }] as const] : []));

  return stringify({ ...reszta, name: 'Zdalnie', on: { push: { branches: [`${GALAZ}**`] } }, jobs: Object.fromEntries(zadania) });
}

const CZEGO_SZUKAC = /^\s*(?:FAIL\s|\d+\) \[|(?:Assertion|Timeout|Type|Range|Reference)?Error:|.+: error TS\d+|ZLE\s)|: \S+, jest \d+, wolno \d+/u;

const NAJWIECEJ_WIERSZY = 40;

export function coPadlo(dziennik: string): string[] {
  const wiersze = dziennik.split('\n').map((wiersz) => wiersz.replace(/^\S+Z /u, '')).filter((wiersz) => CZEGO_SZUKAC.test(wiersz));

  return [...new Set(wiersze)].slice(0, NAJWIECEJ_WIERSZY);
}
