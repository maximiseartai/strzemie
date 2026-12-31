/** Uruchomienie cudzego kodu w osobnym procesie: bez plików, sieci i środowiska, z limitem czasu i pamięci. */
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { odczytaj, odczytajJson, pewne } from '@strzemie/silnik/granica';
import { z } from 'zod';
import type { Nazwy } from './umowa.ts';

const WYKONAWCA = fileURLToPath(new URL('./piaskownica-czyta-tylko-siebie.mjs', import.meta.url));

export interface Zlecenie {
  /** Funkcja `oblicz` z `sprawdzKod`. */
  kod: string;
  nazwy: Nazwy;
  /** Wejścia belek w kolejności `nazwy.wejscia`. */
  wiersze: readonly (readonly number[])[];
  /** Ile razy zmierzyć czas. 0 = bez pomiaru. */
  powtorzenia?: number;
  limitMs?: number;
}

const zCzasNaBelkeNs = z.array(z.number());

const zPomiarCzasu = z.object({ oblicz: zCzasNaBelkeNs, narzut: zCzasNaBelkeNs });

export type PomiarCzasu = z.infer<typeof zPomiarCzasu>;

const zOdWykonawcy = z.object({ wyniki: z.array(z.array(z.union([z.number(), z.string()]))), czas: zPomiarCzasu.nullable() });

const zLiczby = z.array(z.array(z.number()));

export type WynikWykonania =
  | { ok: true; /** Wyniki w kolejności `nazwy.wyjscia`. */ wyniki: number[][]; czas: PomiarCzasu | null }
  | { ok: false; bledy: string[] };

const LIMIT_MS = 5000;

/** Proces Node, który może przeczytać tylko własny skrypt. Zapis, inne procesy, wątki i dodatki są wyłączone. */
export const argumentyProcesu = (skrypt: string): string[] =>
  ['--permission', `--allow-fs-read=${skrypt}`, '--max-old-space-size=256', '--disable-proto=throw', skrypt];

export function wykonaj({ kod, nazwy, wiersze, powtorzenia = 0, limitMs = LIMIT_MS }: Zlecenie): WynikWykonania {
  const proces = spawnSync(
    process.execPath,
    argumentyProcesu(WYKONAWCA),
    {
      input: JSON.stringify({ kod, nazwy, wiersze, powtorzenia, limitMs }), encoding: 'utf8', env: {}, cwd: tmpdir(),
      // Limit w środku przerywa kod, a ten na zewnątrz cały proces, gdyby pierwszy zawiódł.
      timeout: 2 * limitMs + 10_000, killSignal: 'SIGKILL', maxBuffer: 64 * 1024 * 1024,
    },
  );
  if (proces.error || proces.status !== 0) return { ok: false, bledy: [opiszAwarie(proces.error, proces.stderr)] };
  const { wyniki, czas } = pewne(odczytajJson(zOdWykonawcy, proces.stdout));
  const liczby = odczytaj(zLiczby, wyniki);
  const bledy = wadliweWyniki(wyniki, nazwy);

  return liczby.ok && bledy.length === 0 ? { ok: true, wyniki: liczby.dane, czas } : { ok: false, bledy };
}

function opiszAwarie(blad: Error | undefined, stderr: string): string {
  if ((blad as NodeJS.ErrnoException | undefined)?.code === 'ETIMEDOUT' || stderr.includes('ERR_SCRIPT_EXECUTION_TIMEOUT')) return 'Kod przekroczył limit czasu.';
  if (stderr.includes('heap out of memory')) return 'Kod przekroczył limit pamięci.';
  const powod = stderr.split('\n').find((w) => /^\w*Error/.test(w)) ?? blad?.message ?? 'nieznany powód';
  return `Kod przerwał działanie: ${powod}`;
}

/** Mówimy, który wynik jest zły i jak często, ale nie dla której belki, bo ten opis trafia do autora kodu. */
function wadliweWyniki(wyniki: (number | string)[][], { wyjscia }: Nazwy): string[] {
  return wyjscia.flatMap((nazwa, k) => {
    const zle = wyniki.map((w) => w[k]!).filter((v) => typeof v !== 'number' || v < 0);
    if (zle.length === 0) return [];
    const przyklad = zle.find((v) => typeof v !== 'number') ?? 'wartość ujemna';
    return [`${nazwa}: ${zle.length} z ${wyniki.length} wyników to nie są skończone liczby nieujemne (np. ${przyklad}).`];
  });
}
