/**
 * Pliki zestawu: JSON z założeniami, CSV dla programów (przecinek, kropka dziesiętna) i CSV dla polskiego Excela
 * (średnik, przecinek dziesiętny, znacznik BOM). Obok CSV leży `.meta.json` z tą samą treścią co JSON, bez rekordów.
 */
import { zMeta, zRekord, zZestaw, type Meta, type Rekord, type Zestaw } from './rekord.ts';
import { odczytajJson, pewne } from '@strzemie/silnik/granica';
import { doArkusza } from '@strzemie/silnik/zapis';

export const FORMATY = {
  json: { rozszerzenie: '.json', mime: 'application/json; charset=utf-8', zapisz: zestawNaJson },
  csv: { rozszerzenie: '.csv', mime: 'text/csv; charset=utf-8', zapisz: (z: Zestaw) => rekordyNaCsv(z.rekordy, 'csv') },
  'csv-excel': { rozszerzenie: '.excel.csv', mime: 'text/csv; charset=utf-8', zapisz: (z: Zestaw) => rekordyNaCsv(z.rekordy, 'csv-excel') },
  meta: { rozszerzenie: '.meta.json', mime: 'application/json; charset=utf-8', zapisz: (z: Zestaw) => metaNaJson(z) },
} as const;
export type Format = keyof typeof FORMATY;

/** Jeden rekord w wierszu, żeby plik dało się przeglądać i porównywać. */
function zestawNaJson({ rekordy, ...meta }: Zestaw): string {
  const naglowek = JSON.stringify(meta, null, 2).slice(0, -2);
  return `${naglowek},\n  "rekordy": [\n${rekordy.map((r) => `    ${JSON.stringify(r)}`).join(',\n')}\n  ]\n}\n`;
}

export const jsonNaZestaw = (tekst: string): Zestaw => pewne(odczytajJson(zZestaw, tekst));

const metaNaJson = (zestaw: Zestaw): string => `${JSON.stringify({ ...zestaw, rekordy: undefined }, null, 2)}\n`;

export const jsonNaMeta = (tekst: string): Meta => pewne(odczytajJson(zMeta, tekst));

const BOM = '\uFEFF';
export const KOLUMNY = Object.keys(zRekord.shape) as (keyof Rekord)[];
const TEKSTOWE: ReadonlySet<string> = new Set<keyof Rekord>(['id', 'zbior', 'beton', 'ogranicza_v']);

export function rekordyNaCsv(rekordy: readonly Rekord[], odmiana: 'csv' | 'csv-excel'): string {
  const excel = odmiana === 'csv-excel';
  const komorka = (v: string | number) => (typeof v === 'number' ? doArkusza(v, excel ? ',' : '.') : v);
  const wiersze = [KOLUMNY, ...rekordy.map((r) => KOLUMNY.map((k) => komorka(r[k])))].map((w) => w.join(excel ? ';' : ','));
  return excel ? `${BOM}${wiersze.join('\r\n')}\r\n` : `${wiersze.join('\n')}\n`;
}

/** Czyta obie odmiany CSV. Rozpoznaje je po separatorze w nagłówku. */
export function csvNaRekordy(tekst: string): Rekord[] {
  const [naglowek = '', ...wiersze] = tekst.replace(BOM, '').trimEnd().split(/\r?\n/);
  const excel = naglowek.includes(';');
  const separator = excel ? ';' : ',';
  const kolumny = naglowek.split(separator);
  return wiersze.map((wiersz) => zRekord.parse(Object.fromEntries(wiersz.split(separator).map((v, i) => {
    const kolumna = kolumny[i]!;
    return [kolumna, TEKSTOWE.has(kolumna) ? v : Number(excel ? v.replace(',', '.') : v)];
  }))));
}
