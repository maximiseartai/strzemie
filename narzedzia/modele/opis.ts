import { globSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

import { odczytajJson } from '@strzemie/silnik/granica';
import { z } from 'zod';

const zMutacja = z.strictObject({ nazwa: z.string().min(1), gdzie: z.string().min(1), zamien: z.tuple([z.string().min(1), z.string()]), lamie: z.string().min(1), konfiguracja: z.string().optional() });

const zOpis = z.strictObject({
  obietnice: z.record(z.string(), z.string().min(1)),
  kod: z.record(z.string(), z.array(z.string()).nonempty()),
  mutacje: z.array(zMutacja).nonempty(),
  znane: z.record(z.string(), z.strictObject({ konfiguracja: z.string(), co: z.string().min(1) })),
  potwierdzono: z.string(),
  skroty: z.record(z.string(), z.string()),
});

export type Opis = z.infer<typeof zOpis>;

export type Mutacja = z.infer<typeof zMutacja>;

export interface Model {
  readonly obszar: string;
  readonly nazwa: string;
  readonly plikOpisu: string;
  readonly umiejetnosc: string;
  readonly wszystkiePliki: string;
  readonly specyfikacja: string;
  readonly konfiguracje: readonly { readonly plik: string; readonly tresc: string }[];
  readonly opis: Opis;
}

const REGULA_W_KONFIGURACJI = /^(?:INVARIANT|PROPERTY) +(\w+)$/gmu;

export const regulyKonfiguracji = (tresc: string): string[] => [...tresc.matchAll(REGULA_W_KONFIGURACJI)].flatMap(([, nazwa]) => (nazwa === undefined ? [] : [nazwa]));

export function zostawReguly(tresc: string, zostaje: (regula: string) => boolean): string {
  return tresc.replaceAll(REGULA_W_KONFIGURACJI, (wiersz, nazwa: string) => (zostaje(nazwa) ? wiersz : ''));
}

function sprawdzZgodnosc({ obszar, konfiguracje, opis, specyfikacja }: Model): void {
  const obiecane = new Set(Object.keys(opis.obietnice));

  for (const { plik, tresc } of konfiguracje) {
    for (const regula of regulyKonfiguracji(tresc)) {
      if (!obiecane.has(regula)) throw new Error(`${obszar}: ${plik} sprawdza ${regula}, a opis.json nie mówi, co to za obietnica.`);
    }
  }

  const sprawdzane = new Set(konfiguracje.flatMap(({ tresc }) => regulyKonfiguracji(tresc)));
  const psuteMutacja = new Set(opis.mutacje.map(({ lamie }) => lamie));

  for (const obietnica of obiecane) {
    if (!sprawdzane.has(obietnica)) throw new Error(`${obszar}: żadna konfiguracja nie sprawdza obietnicy ${obietnica}.`);

    if (!psuteMutacja.has(obietnica)) throw new Error(`${obszar}: obietnica ${obietnica} nie ma mutacji, więc nie wiadomo, czy umie paść.`);
  }

  for (const [obietnica, { konfiguracja }] of Object.entries(opis.znane)) {
    if (!konfiguracje.some(({ plik, tresc }) => basename(plik) === konfiguracja && regulyKonfiguracji(tresc).includes(obietnica))) throw new Error(`${obszar}: znane naruszenie ${obietnica} wskazuje ${konfiguracja}, a ta konfiguracja go nie sprawdza.`);
  }

  for (const { nazwa, zamien: [stare] } of opis.mutacje) {
    if (specyfikacja.split(stare).length !== 2) throw new Error(`${obszar}: tekst mutacji „${nazwa}” musi stać w modelu dokładnie raz.`);
  }
}

export function wczytajModele(katalog: string, wybrane: readonly string[]): Model[] {
  const modele = globSync('.agents/skills/verify-*/model/opis.json', { cwd: katalog }).toSorted().map((plikOpisu) => {
    const obszar = basename(dirname(dirname(plikOpisu))).slice('verify-'.length);
    const folder = dirname(plikOpisu);
    const wczytaj = (plik: string): string => readFileSync(join(katalog, plik), 'utf8');
    const [tla] = globSync(`${folder}/*.tla`, { cwd: katalog });

    if (tla === undefined) throw new Error(`${obszar}: w ${folder} nie ma pliku .tla.`);
    const opis = odczytajJson(zOpis, wczytaj(plikOpisu));

    if (!opis.ok) throw new Error(`${plikOpisu}: ${opis.powod}`);

    const model: Model = {
      obszar, nazwa: basename(tla, '.tla'), plikOpisu, umiejetnosc: wczytaj(join(dirname(folder), 'SKILL.md')),
      wszystkiePliki: globSync(`${dirname(folder)}/**/*.*`, { cwd: katalog }).map(wczytaj).join('\n'), specyfikacja: wczytaj(tla), opis: opis.dane,
      konfiguracje: globSync(`${folder}/*.cfg`, { cwd: katalog }).toSorted().map((plik) => ({ plik, tresc: wczytaj(plik) })),
    };

    sprawdzZgodnosc(model);

    return model;
  });

  for (const obszar of wybrane) {
    if (!modele.some((m) => m.obszar === obszar)) throw new Error(`Nie ma modelu „${obszar}”. Są: ${modele.map((m) => m.obszar).join(', ')}.`);
  }

  return wybrane.length === 0 ? modele : modele.filter(({ obszar }) => wybrane.includes(obszar));
}
