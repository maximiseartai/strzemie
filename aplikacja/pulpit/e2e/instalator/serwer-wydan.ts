import { once } from 'node:events';
import { globSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { basename, join, resolve } from 'node:path';

const PORT_WPISANY_W_KONTO_STUDENTA = 47_823;

const WYDANIA = resolve(import.meta.dirname, '../../paczki/aktualizacje');

export type Wystawione = 'nowsza' | 'zepsuta' | 'niepodpisana' | 'obca';

export interface SerwerWydan {
  wystaw(co: Wystawione): void;
  pobrane(): readonly string[];
  numeryInstalacji(): readonly string[];
  zamknij(): Promise<void>;
}

export function instalatorWydania(katalog: 'starsza' | 'nowsza'): string {
  const [plik] = globSync('*instalator.exe', { cwd: join(WYDANIA, katalog) });

  if (plik === undefined) {
    throw new Error(`Nie ma instalatora w ${join(WYDANIA, katalog)}.`);
  }

  return join(WYDANIA, katalog, plik);
}

function zepsuj(plik: Buffer): Buffer {
  const srodek = Math.floor(plik.length / 2);

  plik.fill(0, srodek, srodek + 64);

  return plik;
}

export async function wystawWydania(): Promise<SerwerWydan> {
  let wystawione: Wystawione = 'nowsza';

  let pobrane: string[] = [];

  const numeryInstalacji: string[] = [];

  const serwer = createServer((pytanie, odpowiedz) => {
    const nazwa = basename(new URL(pytanie.url ?? '/', 'http://localhost').pathname);

    pobrane.push(nazwa);
    numeryInstalacji.push(...[pytanie.headers['x-user-staging-id'] ?? ''].flat().filter((numer) => numer !== ''));
    readFile(join(WYDANIA, wystawione === 'zepsuta' ? 'nowsza' : wystawione, nazwa)).then(
      (tresc) => odpowiedz.writeHead(200).end(wystawione === 'zepsuta' && nazwa.endsWith('.exe') ? zepsuj(tresc) : tresc),
      () => odpowiedz.writeHead(404).end(),
    );
  });

  serwer.listen(PORT_WPISANY_W_KONTO_STUDENTA, '127.0.0.1');
  await once(serwer, 'listening');

  return {
    wystaw(co) {
      wystawione = co;
      pobrane = [];
    },
    pobrane: () => pobrane,
    numeryInstalacji: () => numeryInstalacji,
    async zamknij() {
      serwer.closeAllConnections();
      serwer.close();
      await once(serwer, 'close');
    },
  };
}
