import { appendFileSync, closeSync, existsSync, mkdirSync, openSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export interface Zgloszenie {
  readonly galaz: string;
  readonly zgloszona: string;
}

export type Zdarzenie =
  | { readonly co: 'zgloszona' | 'wycofana'; readonly galaz: string }
  | { readonly co: 'proba'; readonly sha: string; readonly main: string; readonly galezie: readonly string[]; readonly wynik: 'PASS' | 'FAIL'; readonly powody: readonly string[] }
  | { readonly co: 'wyladowalaby'; readonly sha: string; readonly drzewo: string; readonly main: string; readonly galezie: readonly string[] }
  | { readonly co: 'odbita'; readonly galaz: string; readonly sha: string; readonly powody: readonly string[] }
  | { readonly co: 'jest-w-main'; readonly galaz: string; readonly sha: string; readonly zdaniemKolejki: 'wyladowalaby' | 'odbita' | 'nie sprawdzona' }
  | { readonly co: 'znalezione-potem'; readonly gdzie: string; readonly opis: string; readonly blokada: string };

export type Wpis = Zdarzenie & { readonly kiedy: string };

export interface Magazyn {
  readonly zgloszenia: () => readonly Zgloszenie[];
  readonly zapiszZgloszenia: (zgloszenia: readonly Zgloszenie[]) => void;
  readonly dopisz: (zdarzenie: Zdarzenie) => void;
  readonly wpisy: () => readonly Wpis[];
  readonly zBlokada: <T>(wykonaj: () => Promise<T>) => Promise<T>;
}

function procesZyje(pid: number): boolean {
  try {
    process.kill(pid, 0);

    return true;
  } catch {
    return false;
  }
}

function zajmij(blokada: string): void {
  try {
    const plik = openSync(blokada, 'wx');

    writeFileSync(plik, String(process.pid));
    closeSync(plik);
  } catch {
    const pid = Number(readFileSync(blokada, 'utf8'));

    if (pid > 0 && procesZyje(pid)) {
      throw new Error(`Kolejkę prowadzi już proces ${pid}. Do main pisze tylko jeden.`);
    }

    rmSync(blokada);
    zajmij(blokada);
  }
}

export function otworzMagazyn(katalog: string): Magazyn {
  mkdirSync(katalog, { recursive: true });

  const plikZgloszen = join(katalog, 'zgloszenia.json');

  const plikDziennika = join(katalog, 'dziennik.jsonl');

  const blokada = join(katalog, 'blokada');

  return {
    zgloszenia: () => {
      const zgloszenia: readonly Zgloszenie[] = existsSync(plikZgloszen) ? JSON.parse(readFileSync(plikZgloszen, 'utf8')) : [];

      return zgloszenia;
    },
    zapiszZgloszenia: (zgloszenia) => {
      writeFileSync(`${plikZgloszen}.nowy`, `${JSON.stringify(zgloszenia, null, 2)}\n`);
      renameSync(`${plikZgloszen}.nowy`, plikZgloszen);
    },
    dopisz: (zdarzenie) => {
      appendFileSync(plikDziennika, `${JSON.stringify({ kiedy: new Date().toISOString(), ...zdarzenie })}\n`);
    },
    wpisy: () =>
      existsSync(plikDziennika)
        ? readFileSync(plikDziennika, 'utf8')
            .trimEnd()
            .split('\n')
            .map((wiersz) => {
              const wpis: Wpis = JSON.parse(wiersz);

              return wpis;
            })
        : [],
    zBlokada: async (wykonaj) => {
      zajmij(blokada);

      try {
        return await wykonaj();
      } finally {
        rmSync(blokada);
      }
    },
  };
}
