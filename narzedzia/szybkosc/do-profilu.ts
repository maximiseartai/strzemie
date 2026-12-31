import { Session } from 'node:inspector/promises';
import { wczytajPomiary } from './wczytaj-pomiary.ts';

const ROZGRZEWKA_MS = 700;

const PROFILUJ_MS = 2000;

const NAJMNIEJ_RAZY = 5;

const CO_ILE_MIKROSEKUND = 200;

const [, , plik = '', szukana = ''] = process.argv;

const pomiar = (await wczytajPomiary(plik)).find(({ nazwa }) => nazwa === szukana);

if (pomiar === undefined) {
  throw new Error(`Nie ma pomiaru „${szukana}”.`);
}

const { przed, praca } = pomiar.przygotuj(0);

let nr = 0;

function pracuj(ms: number): number {
  const od = nr;

  const start = performance.now();

  while (nr - od < NAJMNIEJ_RAZY || performance.now() - start < ms) {
    przed?.(nr);
    praca(nr);
    nr += 1;
  }

  return nr - od;
}

pracuj(ROZGRZEWKA_MS);

const sesja = new Session();

sesja.connect();

await sesja.post('Profiler.enable');

await sesja.post('Profiler.setSamplingInterval', { interval: CO_ILE_MIKROSEKUND });

await sesja.post('Profiler.start');

const razy = pracuj(PROFILUJ_MS);

const { profile } = await sesja.post('Profiler.stop');

process.stdout.write(JSON.stringify({ razy, profil: profile }));
