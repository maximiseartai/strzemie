import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

const WERSJA = '1.7.4';

const ADRES = `https://github.com/tlaplus/tlaplus/releases/download/v${WERSJA}/tla2tools.jar`;

const SKROT = '936a262061c914694dfd669a543be24573c45d5aa0ff20a8b96b23d01e050e88';

const NAJWIECEJ_PROB = 3;

export const PROB_NARAZ_NA_GITHUBIE = 4;

export interface Narzedzia {
  readonly java: string;
  readonly jar: string;
}

export interface Zlecenie {
  readonly nazwa: string;
  readonly specyfikacja: string;
  readonly konfiguracja: string;
  readonly watkow: number;
}

export type Werdykt = { readonly stan: 'trzyma'; readonly stanow: number } | { readonly stan: 'pada'; readonly regula: string } | { readonly stan: 'blad'; readonly wyjscie: string };

async function pobierz(): Promise<Buffer> {
  for (let proba = 1; ; proba += 1) {
    const odpowiedz = await fetch(ADRES).catch(() => null);

    if (odpowiedz?.ok) return Buffer.from(await odpowiedz.arrayBuffer());

    if (proba === NAJWIECEJ_PROB) throw new Error(`Nie udało się pobrać TLC z ${ADRES}.`);
  }
}

async function znajdzJar(): Promise<string> {
  const katalog = join(homedir(), '.cache/strzemie');
  const jar = join(katalog, `tla2tools-${WERSJA}.jar`);

  if (existsSync(jar)) return jar;
  const tresc = await pobierz();

  if (createHash('sha256').update(tresc).digest('hex') !== SKROT) throw new Error('Pobrany plik TLC jest inny niż spodziewany.');
  mkdirSync(katalog, { recursive: true });
  const nowy = `${jar}.${process.pid}`;
  writeFileSync(nowy, tresc);
  renameSync(nowy, jar);

  return jar;
}

const wyjscie = (program: string, ...argumenty: readonly string[]): string | null => {
  const { status, stdout } = spawnSync(program, argumenty, { encoding: 'utf8' });

  return status === 0 ? stdout.trim() : null;
};

function znajdzJave(): string {
  const zMise = wyjscie('mise', 'where', 'java@temurin-25');
  const kandydaci = [process.env.JAVA_HOME, zMise].flatMap((katalog) => (katalog ? [join(katalog, 'bin/java')] : []));
  const java = [...kandydaci, 'java'].find((program) => wyjscie(program, '-version') !== null);

  if (java === undefined) throw new Error('Modele sprawdza TLC, a on potrzebuje Javy 11 lub nowszej. Zainstaluj ją: mise install java@temurin-25.');

  return java;
}

export const znajdzNarzedzia = async (): Promise<Narzedzia> => ({ java: znajdzJave(), jar: await znajdzJar() });

function werdykt(tekst: string): Werdykt {
  const regula = /^Error: Invariant (\w+) is violated/mu.exec(tekst)?.[1] ?? /^Error: Action property (\w+) is violated/mu.exec(tekst)?.[1];

  if (regula !== undefined) return { stan: 'pada', regula };

  if (tekst.includes('Error: Temporal properties were violated.')) return { stan: 'pada', regula: 'PROPERTY' };

  if (tekst.includes('Error: Deadlock reached.')) return { stan: 'pada', regula: 'CHECK_DEADLOCK' };
  const stanow = /^\d+ states generated, (\d+) distinct states found, 0 states left/mu.exec(tekst)?.[1];

  return tekst.includes('Model checking completed. No error has been found.') && stanow !== undefined ? { stan: 'trzyma', stanow: Number(stanow) } : { stan: 'blad', wyjscie: tekst };
}

export function sprawdzModel({ java, jar }: Narzedzia, { nazwa, specyfikacja, konfiguracja, watkow }: Zlecenie): Promise<Werdykt> {
  const katalog = mkdtempSync(join(tmpdir(), 'strzemie-model-'));
  writeFileSync(join(katalog, `${nazwa}.tla`), specyfikacja);
  writeFileSync(join(katalog, `${nazwa}.cfg`), konfiguracja);

  return new Promise((gotowe, odrzuc) => {
    const proces = spawn(java, [watkow === 1 ? '-XX:+UseSerialGC' : '-XX:+UseParallelGC', '-Xshare:auto', `-Djava.io.tmpdir=${katalog}`, '-cp', jar, 'tlc2.TLC', '-workers', String(watkow), '-fp', '0', '-lncheck', 'final', '-metadir', join(katalog, 'stany'), nazwa], { cwd: katalog, stdio: ['ignore', 'pipe', 'pipe'] });
    let tekst = '';

    for (const strumien of [proces.stdout, proces.stderr]) strumien.setEncoding('utf8').on('data', (kawalek: string) => { tekst += kawalek; });

    proces.once('error', odrzuc);
    proces.once('close', () => {
      rmSync(katalog, { recursive: true, force: true });
      gotowe(werdykt(tekst));
    });
  });
}

