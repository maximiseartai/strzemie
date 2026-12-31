/** Plik, z którego inny program na tym komputerze dowiaduje się, gdzie działa Strzemię. Token jest nowy przy każdym starcie, a port bywa inny, więc nie da się ich wpisać na stałe. */
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export interface PlikPolaczenia {
  adres: string;
  token: string;
  /** Proces programu. Po awarii plik zostaje, a po nim widać, że nikogo już nie ma. */
  pid: number;
}

const sciezka = (dane: string): string => join(dane, 'polaczenie.json');

/** Czyta go tylko właściciel konta, czyli ten, kto i tak może otworzyć samą bazę. */
export const zapiszPolaczenie = (dane: string, p: PlikPolaczenia): void => writeFileSync(sciezka(dane), JSON.stringify(p), { mode: 0o600 });
export const usunPolaczenie = (dane: string): void => rmSync(sciezka(dane), { force: true });

/** null = Strzemię nie działa. */
export function odczytajPolaczenie(dane: string): PlikPolaczenia | null {
  try {
    const p = JSON.parse(readFileSync(sciezka(dane), 'utf8')) as PlikPolaczenia;
    process.kill(p.pid, 0);
    return p;
  } catch {
    return null;
  }
}
