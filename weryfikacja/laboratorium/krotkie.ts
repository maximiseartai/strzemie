/**
 * Belki krótkie, a/d od 1 do 2,5: połowa A zbioru odłożonego, odsłonięta do pracy. Uzupełnia miarkę, w której a/d zaczyna się od 2,5.
 *
 *   npx tsx weryfikacja/laboratorium/krotkie.ts
 */
import { readFileSync } from 'node:fs';
import { z } from 'zod';
import { plikDanych, przygotujBelki } from './miarka/dane.ts';
import { zBadanie } from './miarka/odlozone.ts';
import { przewidz } from './miarka/przewidywanie.ts';

const { belki } = z.object({ belki: z.array(zBadanie) }).parse(JSON.parse(readFileSync(plikDanych('zbior-odloniety-a.json'), 'utf8')));
const policzone = przygotujBelki(belki, new Set()).map((b) => ({ ...b, blad: przewidz(b) - 1 }));
const srednia = (t: readonly number[]) => t.reduce((s, v) => s + v, 0) / t.length;
const proc = (v: number) => `${(100 * v).toFixed(1).replace('.', ',')}%`;

for (const grupa of ['scinanieBezStrzemion', 'scinanieZeStrzemionami'] as const) {
  const l = policzone.filter((b) => b.grupa === grupa);
  const bledy = l.map((b) => Math.abs(b.blad));
  const w = (prog: number) => proc(bledy.filter((v) => v <= prog).length / l.length);
  console.log(`${grupa}: belek ${l.length}, serii ${new Set(l.map((b) => b.badanie.seria)).size}, średni błąd ${proc(srednia(bledy))}, przesunięcie ${proc(srednia(l.map((b) => b.blad)))}, w 5% ${w(0.05)}, w 20% ${w(0.2)}`);
  for (const [od, do_] of [[1, 1.5], [1.5, 2], [2, 2.5]] as const) {
    const c = l.filter((b) => { const ad = b.badanie.schemat.a_mm! / b.badanie.d!; return ad >= od && ad < do_ + (do_ === 2.5 ? 0.01 : 0); });
    if (c.length > 0) console.log(`  a/d ${od} do ${do_}: belek ${c.length}, średni błąd ${proc(srednia(c.map((b) => Math.abs(b.blad))))}, przesunięcie ${proc(srednia(c.map((b) => b.blad)))}`);
  }
}
