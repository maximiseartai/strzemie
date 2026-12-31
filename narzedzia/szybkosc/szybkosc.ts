import { execFile } from 'node:child_process';
import { globSync } from 'node:fs';
import { availableParallelism, loadavg } from 'node:os';
import { join } from 'node:path';
import { parseArgs, promisify } from 'node:util';

import { limitCzasu } from '../../pakiety/silnik/testy/szybkosc.ts';
import { CZASY, wierszCzasu } from '../ci/czasy.ts';
import { mojaCzesc, wczytajCzesc, zCzasem } from '../ci/podzial.ts';
import { przekroczenieGranicy } from './granica.ts';
import { coUroslo } from './profil.ts';
import { bezWplywuKolejnosci, DOKLADANE_RUNDY, mediana, NAJWIECEJ_RUND, PIERWSZE_RUNDY, PROG_SPOWOLNIENIA, rozstrzygnij, type Runda, type Wyrok } from './rozstrzygnij.ts';
import { PLIKI_POMIAROW, type WynikRundy, type ZlecenieRundy } from './umowa.ts';
import { commitOdniesienia, przygotujWersje } from './wersja-odniesienia.ts';

interface Badany {
  readonly plik: string;
  readonly nazwa: string;
  readonly granicaMs: number;
  readonly rundy: Runda[];
  readonly trwaloMs: number[];
  readonly najkrotszeDawnej: Map<string, number>;
  readonly najkrotszeKandydata: Map<string, number>;
}

const RDZENI_NA_RUNDE = 4 / 3;

const RUND_NARAZ = Math.min(4, Math.max(1, Math.floor(availableParallelism() / RDZENI_NA_RUNDE)));

const NAJDLUZSZA_RUNDA_MS = 300_000;

const { values } = parseArgs({
  options: { wobec: { type: 'string' }, 'sztuczne-spowolnienie': { type: 'string', default: '0' }, tylko: { type: 'string', default: '' }, czesc: { type: 'string', default: '1/1' } },
});

const naszaCzesc = wczytajCzesc(values.czesc);

const sztuczneSpowolnienie = Number(values['sztuczne-spowolnienie']);

const odniesienie = commitOdniesienia(values.wobec);

const katalogOdniesienia = przygotujWersje(odniesienie);

for (const sygnal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) {
  process.on(sygnal, () => {
    process.exit(1);
  });
}

const srodowiskoRundy = process.env['BEZ_PAMIECI_KODU'] === '1' ? process.env : { ...process.env, NODE_COMPILE_CACHE: join(katalogOdniesienia, 'skompilowany-kod') };

const bledy: string[] = [];

const ostrzezenia: string[] = [];

const znalezione: Badany[] = [];

const doWyjasnienia: Badany[] = [];

function procent(czesc: number): string {
  return `${czesc < 0 ? '−' : '+'}${Math.abs(100 * czesc).toFixed(1).replace('.', ',')}%`;
}

async function kilkaNaraz<T>(zadania: readonly T[], wykonaj: (zadanie: T) => Promise<void>): Promise<void> {
  const kolejka = [...zadania];

  await Promise.all(
    Array.from({ length: RUND_NARAZ }, async () => {
      for (let zadanie = kolejka.shift(); zadanie !== undefined; zadanie = kolejka.shift()) {
        await wykonaj(zadanie);
      }
    }),
  );
}

async function puscRunde(plik: string, nazwy: readonly string[], nr: number): Promise<WynikRundy | undefined> {
  const zlecenie: ZlecenieRundy = { plikKandydata: join(process.cwd(), plik), plikDawny: join(katalogOdniesienia, plik), nazwy, nr, sztuczneSpowolnienie };

  try {
    const { stdout } = await promisify(execFile)(process.execPath, [join(import.meta.dirname, 'runda.ts'), JSON.stringify(zlecenie)], { maxBuffer: 2 ** 26, timeout: NAJDLUZSZA_RUNDA_MS, env: srodowiskoRundy });

    const wynik: WynikRundy = JSON.parse(stdout);

    return wynik;
  } catch (blad) {
    bledy.push(`${plik}: ${String(blad)}`);

    return undefined;
  }
}

async function wczytajListe(plik: string): Promise<void> {
  const wynik = await puscRunde(plik, [], 0);

  if (wynik === undefined) {
    return;
  }

  if (wynik.bladDawnej !== null) {
    ostrzezenia.push(`${plik} nie daje się wczytać z kodem z main: ${wynik.bladDawnej}`);
  }

  ostrzezenia.push(...wynik.zniknely.map((nazwa) => `„${nazwa}” jest mierzone na main, a tu zniknęło.`));

  for (const { nazwa, granicaMs, porownywalny } of wynik.opisy) {
    if (nazwa.includes(values.tylko)) {
      if (porownywalny === 'tak') {
        znalezione.push({ plik, nazwa, granicaMs, rundy: [], trwaloMs: [], najkrotszeDawnej: new Map(), najkrotszeKandydata: new Map() });
      } else {
        ostrzezenia.push(`„${nazwa}” nie ma z czym porównać, bo ${porownywalny === 'nowy' ? 'na main nie ma takiego pomiaru' : 'zmieniło się samo zadanie'}.`);
      }
    }
  }
}

function dopiszNajkrotsze(najkrotsze: Map<string, number>, nowe: readonly (readonly [przypadek: string, ms: number])[]): void {
  for (const [przypadek, ms] of nowe) {
    najkrotsze.set(przypadek, Math.min(najkrotsze.get(przypadek) ?? Number.POSITIVE_INFINITY, ms));
  }
}

async function runda(nr: number, plik: string, pomiary: readonly Badany[]): Promise<void> {
  const wynik = await puscRunde(plik, pomiary.map(({ nazwa }) => nazwa), nr);

  for (const { nazwa, spowolnienie, trwaloMs, najkrotszeDawnej, najkrotszeKandydata } of wynik?.wyniki ?? []) {
    const pomiar = pomiary.find((badany) => badany.nazwa === nazwa);

    if (pomiar !== undefined) {
      pomiar.rundy.push({ nr, spowolnienie });
      pomiar.trwaloMs.push(trwaloMs);
      dopiszNajkrotsze(pomiar.najkrotszeDawnej, najkrotszeDawnej);
      dopiszNajkrotsze(pomiar.najkrotszeKandydata, najkrotszeKandydata);
    }
  }
}

const typoweSpowolnienie = ({ rundy }: Badany): number => mediana(bezWplywuKolejnosci(rundy));

function wyrok({ rundy }: Badany): Wyrok {
  return rozstrzygnij(rundy);
}

await kilkaNaraz(globSync(PLIKI_POMIAROW), wczytajListe);

const naszePomiary = new Set(mojaCzesc(zCzasem(znalezione.map(({ nazwa }) => nazwa).toSorted(), CZASY.szybkosc), naszaCzesc, 1));

const badane = znalezione.filter(({ nazwa }) => naszePomiary.has(nazwa));

for (let zrobione = 0; zrobione < NAJWIECEJ_RUND && bledy.length === 0; ) {
  const nierozstrzygniete = badane.filter((pomiar) => zrobione === 0 || wyrok(pomiar) === 'za duży szum');

  const rund = zrobione === 0 ? PIERWSZE_RUNDY : DOKLADANE_RUNDY;

  const poPlikach = Map.groupBy(nierozstrzygniete, ({ plik }) => plik);

  const od = zrobione;

  await kilkaNaraz(
    Array.from({ length: rund }, (_, i) => od + i).flatMap((nr) => [...poPlikach].map(([plik, pomiary]) => ({ nr, plik, pomiary }))),
    ({ nr, plik, pomiary }) => runda(nr, plik, pomiary),
  );

  zrobione += rund;

  if (poPlikach.size === 0) {
    break;
  }
}

for (const pomiar of badane.toSorted((a, b) => typoweSpowolnienie(b) - typoweSpowolnienie(a))) {
  const najwolniejszyPrzypadekMs = Math.max(...pomiar.najkrotszeKandydata.values());

  const opis = `„${pomiar.nazwa}” ${procent(typoweSpowolnienie(pomiar))} wobec main, ${pomiar.rundy.length} rund, ${najwolniejszyPrzypadekMs.toFixed(1).replace('.', ',')} ms`;

  const jaki = wyrok(pomiar);

  console.log(`  ${opis}`);
  console.log(wierszCzasu('szybkosc', pomiar.nazwa, pomiar.trwaloMs.reduce((suma, ms) => suma + ms, 0) / 1000 / RUND_NARAZ));

  if (jaki === 'wolniejszy') {
    bledy.push(`${opis}: wolniejszy o ponad ${100 * PROG_SPOWOLNIENIA}%.`);
  } else if (jaki === 'za duży szum') {
    bledy.push(`${opis}: za duży szum, żeby rozstrzygnąć. Powtórz, gdy komputer będzie mniej zajęty.`);
  } else if (jaki === 'w normie mimo szumu') {
    ostrzezenia.push(`${opis}: maszyna mierzyła bardzo nierówno, więc wierzymy tylko medianie.`);
  }

  if (jaki === 'wolniejszy' || jaki === 'za duży szum') {
    doWyjasnienia.push(pomiar);
  }

  const przekroczenie = przekroczenieGranicy({
    dawnaMs: Math.max(...pomiar.najkrotszeDawnej.values()),
    kandydatMs: najwolniejszyPrzypadekMs,
    granicaMs: pomiar.granicaMs,
    granicaTegoKomputeraMs: limitCzasu(pomiar.granicaMs),
    graniceUstalonoNaTakimKomputerze: process.platform === 'darwin' && process.arch === 'arm64',
  });

  if (przekroczenie !== undefined) {
    ostrzezenia.push(`„${pomiar.nazwa}” ${przekroczenie}.`);
  }
}

for (const { nazwa, plik } of doWyjasnienia) {
  console.log(`Co urosło w „${nazwa}”, czas własny funkcji:`);

  for (const wiersz of await coUroslo({ katalog: katalogOdniesienia, plik }, { katalog: process.cwd(), plik }, nazwa).catch((blad: Error) => [`nie udało się zmierzyć: ${blad.message}`])) {
    console.log(`  ${wiersz}`);
  }
}

for (const ostrzezenie of ostrzezenia) {
  console.log(`Ostrzeżenie: ${ostrzezenie}`);
}

for (const blad of bledy) {
  console.error(`Szybkość: ${blad}`);
}

console.log(`Szybkość: ${badane.length} pomiarów wobec ${odniesienie.slice(0, 8)}, obciążenie ${(loadavg()[0] ?? 0).toFixed(0)} na ${availableParallelism()} rdzeni.`);

process.exitCode = bledy.length === 0 && badane.length > 0 ? 0 : 1;
