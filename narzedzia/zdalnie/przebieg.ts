import { parse, stringify } from 'yaml';
import { z } from 'zod';

export const GALAZ = 'zdalnie/';

export const PLIK_PRZEBIEGU = '.github/workflows/zdalnie.yml';

const zKrok = z.looseObject({ run: z.string().optional() });

const zZadanie = z.looseObject({
  name: z.string(),
  'runs-on': z.string(),
  needs: z.unknown().optional(),
  if: z.unknown().optional(),
  strategy: z.looseObject({ matrix: z.looseObject({ czesc: z.array(z.number()).optional() }) }).optional(),
  steps: z.array(zKrok).optional(),
});

const zPrzebieg = z.looseObject({ jobs: z.record(z.string(), zZadanie) });

const TYLKO_DLA_MAIN = 'sprawdzony';

export const DOMYSLNE = ['testy', 'statyczne'];

export const zModelami = (zadania: readonly string[]): string[] => zadania.flatMap((zadanie) => (zadanie === 'statyczne' && !zadania.includes('modele') ? [zadanie, 'modele'] : [zadanie]));

const PUSZCZA_WYBRANE_PLIKI = new Map([
  ['testy', { zamiast: 'npm run bramka -- testy', program: 'narzedzia/ci/testy.ts' }],
  ['przegladarka', { zamiast: 'npm run bramka -- e2e', program: 'narzedzia/ci/e2e.ts' }],
]);

export interface Wycinek {
  readonly pliki: readonly string[];
  readonly czesci: number;
}

type Zadanie = z.output<typeof zZadanie>;

function tylkoWycinek(nazwa: string, { strategy, steps = [], ...zadanie }: Zadanie, { pliki, czesci }: Wycinek): Zadanie {
  const wymiana = PUSZCZA_WYBRANE_PLIKI.get(nazwa);

  if (wymiana === undefined || !steps.some(({ run = '' }) => run.startsWith(wymiana.zamiast))) throw new Error(`Zadanie „${nazwa}” nie umie puścić wybranych plików.`);
  const run = `node ${wymiana.program} \${{ matrix.czesc }}/${czesci} ${pliki.map((plik) => `'${plik}'`).join(' ')}`;

  return {
    ...zadanie,
    strategy: { ...strategy, matrix: { czesc: Array.from({ length: czesci }, (_, nr) => nr + 1) } },
    steps: steps.map((krok) => (krok.run?.startsWith(wymiana.zamiast) === true ? { ...krok, run } : krok)),
  };
}

export const zadaniaBramki = (sprawdz: string): Readonly<Record<string, Zadanie>> => zPrzebieg.parse(parse(sprawdz)).jobs;

export function ktoreZadanie(sprawdz: string, naGitHubie: string): string | undefined {
  return Object.entries(zadaniaBramki(sprawdz)).find(([, { name }]) => naGitHubie.startsWith(name.split('${{')[0] ?? name))?.[0];
}

export const nazwyZadan = (sprawdz: string): string[] => Object.keys(zadaniaBramki(sprawdz)).filter((nazwa) => nazwa !== TYLKO_DLA_MAIN);

export function nieznane(sprawdz: string, wybrane: readonly string[]): string | undefined {
  const znane = nazwyZadan(sprawdz);
  const obce = wybrane.filter((nazwa) => !znane.includes(nazwa));

  return obce.length === 0 ? undefined : `Nie ma zadań: ${obce.join(', ')}. Są: ${znane.join(', ')}.`;
}

export function przebiegNaZadanie(sprawdz: string, wybrane: readonly string[], wycinki: ReadonlyMap<string, Wycinek> = new Map()): string {
  const { jobs, ...reszta } = zPrzebieg.parse(parse(sprawdz));

  const zadania = Object.entries(jobs).flatMap(([nazwa, { needs: _czekaNaMain, if: _warunek, ...zadanie }]) => {
    const wycinek = wycinki.get(nazwa);

    return wybrane.includes(nazwa) ? [[nazwa, { ...(wycinek === undefined ? zadanie : tylkoWycinek(nazwa, zadanie, wycinek)), 'continue-on-error': true }] as const] : [];
  });

  return stringify({ ...reszta, name: 'Zdalnie', on: { push: { branches: [`${GALAZ}**`] } }, jobs: Object.fromEntries(zadania) });
}

const CZEGO_SZUKAC = /^\s*(?:FAIL\s|\d+\) \[|(?:Assertion|Timeout|Type|Range|Reference)?Error:|.+: error TS\d+|ZLE\s)|: \S+, jest \d+, wolno \d+/u;

const NAJWIECEJ_WIERSZY = 40;

export function coPadlo(dziennik: string): string[] {
  const wiersze = dziennik.split('\n').map((wiersz) => wiersz.replace(/^\S+Z /u, '')).filter((wiersz) => CZEGO_SZUKAC.test(wiersz));

  return [...new Set(wiersze)].slice(0, NAJWIECEJ_WIERSZY);
}
