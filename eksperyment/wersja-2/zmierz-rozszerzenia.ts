/**
 * Pomiar rozszerzeń na belkach rozwojowych, ziarno z PLAN.md. Belki z silnika czekają w .tmp, więc drugi pomiar trwa chwilę.
 *   node eksperyment/wersja-2/zmierz-rozszerzenia.ts [nazwa...] [--zapisz nr werdykt opis uwaga]
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { jakWPierwszymEtapie, KATALOG, niespelnione, ocena, REPO, warunkiRozszerzenia, zlozonosc } from './miernik.ts';
import { losuj, ROZSZERZENIA, type BelkaZWynikiem, type Rozszerzenie } from './rozszerzenia.ts';

const argumenty = process.argv.slice(2);
const i = argumenty.indexOf('--zapisz');
const [, nr, werdykt, opis, uwaga] = i < 0 ? [] : argumenty.slice(i);
const nazwy = (i < 0 ? argumenty : argumenty.slice(0, i)) as Rozszerzenie[];
const PAMIEC = join(REPO, '.tmp/wersja-2');
mkdirSync(PAMIEC, { recursive: true });

function belki(r: Rozszerzenie): BelkaZWynikiem[] {
  const plik = join(PAMIEC, `${r}.json`);
  if (!existsSync(plik)) writeFileSync(plik, JSON.stringify(losuj(r, 2001, 500)));
  return JSON.parse(readFileSync(plik, 'utf8')) as BelkaZWynikiem[];
}

for (const r of nazwy.length ? nazwy : ROZSZERZENIA) {
  const z = belki(r);
  const w = warunkiRozszerzenia(r, z, jakWPierwszymEtapie);
  console.log(`\n${r}, ${z.length} belek`);
  for (const q of w) console.log(`  ${q.wielkosc.padEnd(9)} średnia ${q.srednia.toFixed(3)}%  p95 ${q.miary.p95.toFixed(3)}%  najgorsza ${q.najgorsza.toFixed(2)}% ${q.miary.najgorszy?.id ?? ''}  ${q.miary.zgodnoscZarysowania === null ? '' : `rysa rozpoznana ${q.miary.zgodnoscZarysowania.toFixed(1)}%`}`);
  if (nr) {
    const liczby = JSON.stringify(w.flatMap((q) => [Number(q.srednia.toFixed(4)), Number(q.najgorsza.toFixed(3))]));
    appendFileSync(join(KATALOG, 'dziennik.tsv'), `${[nr, `${r}: ${opis}`, '', ocena(w).toFixed(4), '', `${niespelnione(w)} z ${2 * w.length}`, zlozonosc().dzialania, '', werdykt, uwaga, liczby].join('\t')}\n`);
  }
}
