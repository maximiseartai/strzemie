import { globSync } from 'node:fs';

const NAJWIECEJ_PLIKOW_TUTAJ = 60;

const Z_WARTOSCIA = /^(?:--(?:maxWorkers|minWorkers|reporter|testTimeout|hookTimeout|testNamePattern|project|outputFile|bail|retry|pool|config|root|dir|changed|shard)|-[trc])$/u;

export function plikiZPolecenia(argumenty: readonly string[], wszystkie: readonly string[]): readonly string[] {
  const filtry = argumenty.filter((argument, nr) => !argument.startsWith('-') && !Z_WARTOSCIA.test(argumenty[nr - 1] ?? ''));

  return filtry.length === 0 ? wszystkie : wszystkie.filter((plik) => filtry.some((filtr) => plik.includes(filtr.replace(/:\d+$/u, '').replace(/^\.\//u, ''))));
}

export function zatrzymajCalyZestaw(wzory: readonly string[]): void {
  const [, , polecenie, ...argumenty] = process.argv;

  if (process.env.CI !== undefined || process.env.STRZEMIE_WSZYSTKO_TUTAJ !== undefined || polecenie !== 'run') return;
  const ile = plikiZPolecenia(argumenty, globSync([...wzory])).length;

  if (ile <= NAJWIECEJ_PLIKOW_TUTAJ) return;
  console.error(`To ${ile} plików z testami. Tyle naraz liczy GitHub, szybciej i bez zajmowania tego komputera: npm run zdalnie\nTutaj podaj pliki swojej zmiany, najwyżej ${NAJWIECEJ_PLIKOW_TUTAJ}. Bez internetu: STRZEMIE_WSZYSTKO_TUTAJ=1.`);
  process.exit(1);
}
