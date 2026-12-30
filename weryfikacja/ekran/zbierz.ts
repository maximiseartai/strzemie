/**
 * Zbiera dowody dla strony „Sprawdzenie” w jeden plik: aplikacja/web/src/sprawdzenie/dane.json.
 *
 *   npx tsx weryfikacja/ekran/zbierz.ts              przelicza książki, biblioteki i laboratoria, ok. 10 s
 *   npx tsx weryfikacja/ekran/zbierz.ts --sprawdz    tylko porównuje z zapisanym plikiem, ok. 2 s, kod wyjścia 1 = nieaktualny
 *
 * Data zmienia się tylko razem z wynikami, więc ponowne uruchomienie daje ten sam plik.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { z } from 'zod';
import type { DaneSprawdzenia } from '../../aplikacja/web/src/sprawdzenie/typy.ts';
import { probyWPiecu, zbierzKsiazki } from './ksiazki.ts';
import { zbierzLaboratoria } from './laboratoria.ts';
import { zbierzProgramy } from './programy.ts';

const PLIK = new URL('../../aplikacja/web/src/sprawdzenie/dane.json', import.meta.url);
const czytaj = (sciezka: string): unknown => JSON.parse(readFileSync(new URL(sciezka, import.meta.url), 'utf8'));

const dzien = z.iso.date();
const zZnaneBledy = z.array(z.strictObject({ tytul: z.string(), skutek: z.string(), znaleziony: dzien, naprawiony: dzien.nullable() }));

const tylkoSprawdz = process.argv.includes('--sprawdz');
if (!tylkoSprawdz) await import('../laboratorium/licz.ts');

const ksiazki = await zbierzKsiazki();
const { programy, projekty } = zbierzProgramy();
const wyniki: Omit<DaneSprawdzenia, 'data'> = {
  silnik: z.object({ version: z.string() }).parse(czytaj('../../pakiety/silnik/package.json')).version,
  ksiazki, programy, ...zbierzLaboratoria(await probyWPiecu()), projekty, znaneBledy: zZnaneBledy.parse(czytaj('./znane-bledy.json')),
};

const zlozone = (v: unknown): v is object => typeof v === 'object' && v !== null;
/** Czy w środku jest lista, której każdy element zasługuje na własny wiersz. */
const zLista = (v: unknown): boolean => zlozone(v) && ((Array.isArray(v) && v.length > 3 && v.every(zlozone)) || Object.values(v).some(zLista));

/** Każde porównanie i każda belka w osobnym wierszu, żeby w historii było widać, która liczba się zmieniła. */
function zapisz(v: unknown): string {
  if (!zlozone(v) || !zLista(v)) return JSON.stringify(v);
  return Array.isArray(v) ? `[\n${v.map(zapisz).join(',\n')}\n]` : `{\n${Object.entries(v).map(([k, w]) => `${JSON.stringify(k)}: ${zapisz(w)}`).join(',\n')}\n}`;
}
const tekst = (data: string): string => `${zapisz({ ...wyniki, data } satisfies DaneSprawdzenia)}\n`;

const stary = existsSync(PLIK) ? readFileSync(PLIK, 'utf8') : '';
const staraData = /"data": "(\d{4}-\d{2}-\d{2})"/.exec(stary)?.[1];
const aktualny = staraData !== undefined && tekst(staraData) === stary;
if (tylkoSprawdz) {
  console.log(aktualny ? 'Plik jest aktualny.' : 'Plik jest nieaktualny. Uruchom: npx tsx weryfikacja/ekran/zbierz.ts');
  process.exit(aktualny ? 0 : 1);
}
if (!aktualny) writeFileSync(PLIK, tekst(new Date().toLocaleDateString('sv-SE')));
console.log(`${aktualny ? 'Bez zmian' : 'Zapisano'}: ${ksiazki.liczba} przykładów z książek, ${programy.liczba} belek z bibliotek, ${wyniki.laboratoria.belki.length} z laboratoriów.`);
