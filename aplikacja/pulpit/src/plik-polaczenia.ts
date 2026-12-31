/** Plik, z którego inny program na tym komputerze dowiaduje się, gdzie działa Strzemię. Token jest nowy przy każdym starcie, a port bywa inny, więc nie da się ich wpisać na stałe. */
import { rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { odczytajPlikJson } from '../../serwer/src/plik-json.ts';

export interface PlikPolaczenia {
  adres: string;
  token: string;
  /** Proces programu. Po awarii plik zostaje, a po nim widać, że nikogo już nie ma. */
  pid: number;
}

const zPlikPolaczenia = z.object({ adres: z.string(), token: z.string(), pid: z.number().int().positive() });

const sciezka = (dane: string): string => join(dane, 'polaczenie.json');

/** Czyta go tylko właściciel konta, czyli ten, kto i tak może otworzyć samą bazę. */
export const zapiszPolaczenie = (dane: string, p: PlikPolaczenia): void => writeFileSync(sciezka(dane), JSON.stringify(p), { mode: 0o600 });
export const usunPolaczenie = (dane: string): void => rmSync(sciezka(dane), { force: true });

/** null = Strzemię nie działa. */
export function odczytajPolaczenie(dane: string): PlikPolaczenia | null {
  const p = odczytajPlikJson(zPlikPolaczenia, sciezka(dane));

  if (!p) return null;

  try {
    process.kill(p.pid, 0);

    return p;
  } catch {
    return null;
  }
}
