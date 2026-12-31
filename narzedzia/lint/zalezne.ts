import { readFileSync } from 'node:fs';
import { posix } from 'node:path';

const W_PROJEKCIE_TYPOW = /\.tsx?$/u;

const ADRES_IMPORTU = /(?:\bfrom\s*|\bimport\s*\(?\s*|\bnew URL\(\s*)'([^'\n]+)'/gu;

const PAKIET = /^@strzemie\/([\w-]+)/u;

const KATALOG_PAKIETU = /^(?:pakiety|aplikacja)\/[\w-]+\//u;

function cele(plik: string, tresc: string, katalogPakietu: ReadonlyMap<string, string>): string[] {
  return [...tresc.matchAll(ADRES_IMPORTU)].flatMap(([, adres = '']) => {
    if (adres.startsWith('.')) return [posix.join(posix.dirname(plik), adres.replace(/\?.*$/u, ''))];
    const nazwa = PAKIET.exec(adres)?.[1];
    const katalog = nazwa === undefined ? undefined : katalogPakietu.get(nazwa);

    return katalog === undefined ? [] : [katalog];
  });
}

export function zZaleznymi(zmienione: ReadonlySet<string>, pliki: readonly string[], wczytaj: (plik: string) => string = (plik) => readFileSync(plik, 'utf8')): ReadonlySet<string> {
  const katalogPakietu = new Map(pliki.flatMap((plik) => {
    const katalog = plik.endsWith('/package.json') ? KATALOG_PAKIETU.exec(plik)?.[0] : undefined;

    return katalog === undefined ? [] : [[posix.basename(katalog), katalog] as const];
  }));

  const importuja = new Map<string, string[]>();

  for (const plik of pliki) {
    if (!W_PROJEKCIE_TYPOW.test(plik)) continue;

    for (const cel of cele(plik, wczytaj(plik), katalogPakietu)) {
      const znane = importuja.get(cel);

      if (znane) znane.push(plik);
      else importuja.set(cel, [plik]);
    }
  }

  const wynik = new Set(zmienione);
  const pakietyPoDrodze = new Set<string>();
  const kolejka = [...zmienione];

  for (let plik = kolejka.pop(); plik !== undefined; plik = kolejka.pop()) {
    const pakiet = KATALOG_PAKIETU.exec(plik)?.[0];
    const przezPakiet = pakiet === undefined || pakietyPoDrodze.has(pakiet) ? [] : importuja.get(pakiet) ?? [];

    if (pakiet !== undefined) pakietyPoDrodze.add(pakiet);

    for (const zalezny of [...importuja.get(plik) ?? [], ...przezPakiet]) {
      if (wynik.has(zalezny)) continue;
      wynik.add(zalezny);
      kolejka.push(zalezny);
    }
  }

  return wynik;
}
