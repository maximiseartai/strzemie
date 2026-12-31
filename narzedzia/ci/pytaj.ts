import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { setTimeout } from 'node:timers/promises';

import { odczytajJson } from '@strzemie/silnik/granica';
import { z } from 'zod';

const SWIEZE_MS = 5000;

const JEDEN_PYTA_MS = 20_000;

const PAMIETAJ_MS = 24 * 3_600_000;

const ZAPAS_PO_LIMICIE_MS = 3000;

const zZapamietane = z.object({ etag: z.string(), tresc: z.string(), kiedy: z.number() });

const zPrzerwa = z.object({ doKiedy: z.number() });

export class LimitWyczerpany extends Error {
  readonly doKiedy: number;

  constructor(doKiedy: number) {
    super(`GitHub nie przyjmuje pytań do ${new Date(doKiedy).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' })}, bo limit na tę godzinę się skończył.`);
    this.doKiedy = doKiedy;
  }
}

export interface Swiat {
  readonly wyslij: (sciezka: string, etag: string | undefined) => Promise<string>;
  readonly katalog: string;
  readonly teraz: () => number;
}

interface Odpowiedz {
  readonly kod: number;
  readonly naglowek: (nazwa: string) => string | undefined;
  readonly tresc: string;
}

function rozbierz(odpowiedz: string): Odpowiedz {
  const [przerwa] = /\r?\n\r?\n/u.exec(odpowiedz) ?? [];
  const koniec = przerwa === undefined ? odpowiedz.length : odpowiedz.indexOf(przerwa);
  const naglowki = odpowiedz.slice(0, koniec);

  return {
    kod: Number(/^HTTP\/\S+ (\d+)/u.exec(naglowki)?.[1] ?? 0),
    naglowek: (nazwa) => new RegExp(`^${nazwa}: (.*?)\r?$`, 'imu').exec(naglowki)?.[1],
    tresc: odpowiedz.slice(koniec + (przerwa?.length ?? 0)),
  };
}

function wczytaj<Schemat extends z.ZodType>(schemat: Schemat, plik: string): z.output<Schemat> | undefined {
  try {
    const w = odczytajJson(schemat, readFileSync(plik, 'utf8'));

    return w.ok ? w.dane : undefined;
  } catch {
    return undefined;
  }
}

function zapisz(plik: string, dane: z.output<typeof zZapamietane> | z.output<typeof zPrzerwa>): void {
  const obok = `${plik}.${process.pid}`;

  writeFileSync(obok, JSON.stringify(dane));
  renameSync(obok, plik);
}

function zapomnijStare(katalog: string, teraz: number): void {
  for (const nazwa of readdirSync(katalog)) {
    const plik = join(katalog, nazwa);

    if (teraz - (statSync(plik, { throwIfNoEntry: false })?.mtimeMs ?? teraz) > PAMIETAJ_MS) rmSync(plik, { force: true });
  }
}

function ktosJuzPyta(plik: string, teraz: number): boolean {
  const znak = `${plik}.pyta`;

  if (teraz - (statSync(znak, { throwIfNoEntry: false })?.mtimeMs ?? teraz) > JEDEN_PYTA_MS) rmSync(znak, { force: true });

  try {
    closeSync(openSync(znak, 'wx'));

    return false;
  } catch {
    return true;
  }
}

function koniecLimitu({ kod, naglowek }: Odpowiedz, teraz: number): number | undefined {
  if (kod !== 403 && kod !== 429) return undefined;
  const poSekundach = naglowek('Retry-After');

  if (poSekundach !== undefined) return teraz + Number(poSekundach) * 1000;

  return naglowek('X-RateLimit-Remaining') === '0' ? Number(naglowek('X-RateLimit-Reset')) * 1000 : undefined;
}

export function pytajacy({ wyslij, katalog, teraz }: Swiat): (sciezka: string, swiezeMs?: number) => Promise<string> {
  const plikPrzerwy = join(katalog, 'limit.json');

  return async (sciezka, swiezeMs = SWIEZE_MS) => {
    mkdirSync(katalog, { recursive: true });
    const plik = join(katalog, `${createHash('sha256').update(sciezka).digest('hex').slice(0, 24)}.json`);
    const pamietane = wczytaj(zZapamietane, plik);

    if (pamietane && teraz() - pamietane.kiedy < swiezeMs) return pamietane.tresc;
    const przerwa = wczytaj(zPrzerwa, plikPrzerwy);

    if (przerwa && teraz() < przerwa.doKiedy) throw new LimitWyczerpany(przerwa.doKiedy);

    if (pamietane && ktosJuzPyta(plik, Date.now())) return pamietane.tresc;
    const odpowiedz = rozbierz(await wyslij(sciezka, pamietane?.etag).finally(() => rmSync(`${plik}.pyta`, { force: true })));

    if (odpowiedz.kod === 304 && pamietane) {
      zapisz(plik, { ...pamietane, kiedy: teraz() });

      return pamietane.tresc;
    }

    if (odpowiedz.kod === 200) {
      zapisz(plik, { etag: odpowiedz.naglowek('ETag') ?? '', tresc: odpowiedz.tresc, kiedy: teraz() });
      zapomnijStare(katalog, teraz());

      return odpowiedz.tresc;
    }

    const doKiedy = koniecLimitu(odpowiedz, teraz());

    if (doKiedy === undefined) throw new Error(`GitHub odpowiedział ${odpowiedz.kod} na ${sciezka}. ${odpowiedz.tresc.slice(0, 200)}`);
    zapisz(plikPrzerwy, { doKiedy });
    throw new LimitWyczerpany(doKiedy);
  };
}

const wyslijPrzezGh: Swiat['wyslij'] = async (sciezka, etag) =>
  await new Promise((gotowe) => {
    execFile(
      'gh',
      ['api', '-i', `repos/{owner}/{repo}/actions/${sciezka}`, ...(etag ? ['-H', `If-None-Match: ${etag}`] : [])],
      { cwd: join(import.meta.dirname, '../..'), maxBuffer: 2 ** 28, timeout: 20_000 },
      (_blad, stdout) => gotowe(stdout),
    );
  });

export const pytaj = pytajacy({ wyslij: wyslijPrzezGh, katalog: join(process.env['XDG_CACHE_HOME'] ?? join(homedir(), '.cache'), 'strzemie/github'), teraz: Date.now });

export async function pytajCierpliwie(sciezka: string, swiezeMs?: number): Promise<string> {
  for (;;) {
    try {
      return await pytaj(sciezka, swiezeMs);
    } catch (e) {
      if (!(e instanceof LimitWyczerpany)) throw e;
      console.log(`${e.message} Czekam, przebieg na GitHubie idzie dalej.`);
      await setTimeout(e.doKiedy - Date.now() + ZAPAS_PO_LIMICIE_MS);
    }
  }
}
