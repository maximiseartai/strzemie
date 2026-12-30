/**
 * Test końcowy na belkach, których nikt nie użył do pracy nad modelem. Plan: research/21-dokladnosc-przewidywania.md, rozdział 8.
 *
 *   npx tsx weryfikacja/laboratorium/koncowy.ts research/dane/zbior-odlozony.json --zapisz przed.json     modelem sprzed zmian
 *   npx tsx weryfikacja/laboratorium/koncowy.ts research/dane/zbior-odlozony.json --przed przed.json      modelem dzisiejszym, z porównaniem
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { z } from 'zod';
import { plikDanych, przygotujBelki } from './miarka/dane.ts';
import { ocen, porownaj, przedzial } from './miarka/ocena.ts';
import { zBadanie } from './miarka/odlozone.ts';
import { przewidz } from './miarka/przewidywanie.ts';

const { values: opcje, positionals: [sciezka] } = parseArgs({ allowPositionals: true, options: { zapisz: { type: 'string' }, przed: { type: 'string' } } });
if (!sciezka) throw new Error('Podaj plik ze zbiorem odłożonym.');
const tresc = readFileSync(sciezka);
const { sha256 } = z.object({ sha256: z.string() }).parse(JSON.parse(readFileSync(plikDanych('zbior-zapieczetowany.json'), 'utf8')));
if (createHash('sha256').update(tresc).digest('hex') !== sha256) throw new Error('To nie jest zbiór odłożony: skrót pliku się nie zgadza.');

const { belki } = z.object({ belki: z.array(z.intersection(zBadanie, z.object({ polowa: z.enum(['A', 'B']) }))) }).parse(JSON.parse(tresc.toString('utf8')));
// Połowa A bez belek skręcanych była odsłonięta do pracy, więc w teście jej nie ma.
const nowe = przygotujBelki(belki.filter((b) => b.polowa === 'B' || b.grupa === 'skrecanie'));
const stosunki = new Map(nowe.map((b) => [b.badanie.id, przewidz(b)]));
if (opcje.zapisz) writeFileSync(opcje.zapisz, `${JSON.stringify(Object.fromEntries(stosunki), null, 1)}\n`);
const przed = opcje.przed ? z.record(z.string(), z.number()).parse(JSON.parse(readFileSync(opcje.przed, 'utf8'))) : null;

const proc = (v: number): string => `${(100 * v).toFixed(1).replace('-0.0', '0.0').replace('.', ',')}%`;
const TEST = [['Ścinanie bez strzemion', 'scinanieBezStrzemion'], ['Ścinanie ze strzemionami', 'scinanieZeStrzemionami'], ['Skręcanie, przekroje pełne', 'skrecanie']] as const;
for (const [nazwa, grupa] of TEST) {
  const l = nowe.filter((b) => b.grupa === grupa);
  const po = l.map((b) => stosunki.get(b.badanie.id)!);
  const laby = l.map((b) => b.laboratorium);
  const o = ocen(po);
  const [od, do_] = przedzial(po.map((s) => Math.abs(s - 1)), laby);
  console.log(`${nazwa}: belek ${l.length}, laboratoriów ${new Set(laby).size}\n  błąd ${proc(o.blad)} (${proc(od)} do ${proc(do_)}), przesunięcie ${proc(o.przesuniecie)}, w 10% ${proc(o.w10)}, w 20% ${proc(o.w20)}`);
  if (!przed) continue;
  const stare = l.map((b) => przed[b.badanie.id]!);
  const p = porownaj(stare, po, laby);
  const s = ocen(stare);
  console.log(`  przed: błąd ${proc(s.blad)}, przesunięcie ${proc(s.przesuniecie)}, w 20% ${proc(s.w20)}\n  zmiana ${proc(p.zmiana)} (${proc(p.od)} do ${proc(p.do)}): ${p.werdykt}`);
}
