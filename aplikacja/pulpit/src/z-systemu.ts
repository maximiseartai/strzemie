/** Co system kazał otworzyć: pliki i linki z wiersza poleceń, z Findera, ze schowka. Bez Electrona, więc da się to sprawdzić testem. */
import { readFile, stat } from 'node:fs/promises';
import { basename, resolve } from 'node:path';

/** Największa belka ma kilkadziesiąt kilobajtów, a serwer i tak nie przyjmie więcej niż 1 MB. */
const NAJWIEKSZY_PLIK = 5 * 1024 * 1024;

/** Link do rzeczy w Strzemieniu, z każdego adresu, także tego ze strony. Zostaje sama część od #, bo reszta mówi tylko, skąd przyszedł. */
export const linkZTekstu = (tekst: string): string | null => /#[a-z]+(?:=|%3D)[\w-]+/i.exec(tekst)?.[0] ?? null;

export interface DoOtwarcia {
  pliki: string[];
  linki: string[];
}

/** Windows i Linux podają plik i link jako argument, obok przełączników Chromium. */
export function zArgumentow(argumenty: readonly string[], katalog: string): DoOtwarcia {
  const wynik: DoOtwarcia = { pliki: [], linki: [] };
  for (const a of argumenty) {
    if (a.startsWith('strzemie:')) {
      const link = linkZTekstu(a);
      if (link) wynik.linki.push(link);
    } else if (!a.startsWith('-') && /\.json$/i.test(a)) wynik.pliki.push(resolve(katalog, a));
  }
  return wynik;
}

/** Odrzuca z całym zdaniem dla człowieka. */
export async function wczytajPlik(sciezka: string): Promise<{ nazwa: string; tresc: string }> {
  const nazwa = basename(sciezka);
  const dane = await stat(sciezka).catch(() => null);
  if (!dane?.isFile()) throw new Error(`Nie ma pliku „${nazwa}”.`);
  if (dane.size > NAJWIEKSZY_PLIK) throw new Error(`Plik „${nazwa}” jest za duży na projekt Strzemienia.`);
  return { nazwa, tresc: await readFile(sciezka, 'utf8').catch(() => { throw new Error(`Nie można odczytać pliku „${nazwa}”.`); }) };
}
