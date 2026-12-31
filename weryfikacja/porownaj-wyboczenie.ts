/**
 * Porównuje smukłość i siłę krytyczną pręta z klocków z wartościami własnymi (`wyboczenie.py`).
 *
 *   npx tsx weryfikacja/porownaj-wyboczenie.ts
 *
 * Kod wyjścia: 0 = wszystko w tolerancji, 1 = przekroczenie.
 */
import { readFileSync } from 'node:fs';
import { przekrojKlockow, wyboczenieKlockow, zKlocek } from '@strzemie/silnik';

/** Ułamek wartości. Czterdzieści elementów daje wartość własną z błędem poniżej milionowej części. */
const TOLERANCJA = 2e-5;
interface Zadanie { id: string; klocki: unknown[]; L: number; E: number; RH: number; Re: number; mi: [number, number]; lambda: number; lambdaGr: number; Fkr: number }
const zadania = JSON.parse(readFileSync(new URL('./odniesienie/wyboczenie.json', import.meta.url), 'utf8')) as Zadanie[];

const roznice = zadania.flatMap((z) => {
  const p = przekrojKlockow(z.klocki.map((k) => zKlocek.parse(k)));
  const w = p && wyboczenieKlockow(p, z);
  return ([['większa smukłość', w?.plaszczyzny[w.decyduje].lambda, z.lambda], ['smukłość graniczna', w?.lambdaGr, z.lambdaGr], ['siła krytyczna', w?.Fkr, z.Fkr]] as const)
    .map(([wielkosc, nasza, odniesienie]) => ({ wielkosc, id: z.id, odchylka: nasza === undefined ? Infinity : Math.abs(nasza / odniesienie - 1) }));
});
console.log(`\nPręt ściskany osiowo: ${zadania.length} przekrojów z klocków, ze wzoru Eulera ${zadania.filter((z) => z.lambda >= z.lambdaGr).length}, z prostej Tetmajera-Jasińskiego ${zadania.filter((z) => z.lambda < z.lambdaGr).length}`);
for (const wielkosc of new Set(roznice.map((r) => r.wielkosc))) {
  const naj = roznice.filter((r) => r.wielkosc === wielkosc).reduce((a, b) => (b.odchylka > a.odchylka ? b : a));
  console.log(`${wielkosc.padEnd(20)} ${String(zadania.length).padStart(4)}  ${(100 * naj.odchylka).toFixed(5)}%  do ${100 * TOLERANCJA}%  ${naj.id}`);
}
process.exit(roznice.some((r) => r.odchylka > TOLERANCJA) ? 1 : 0);
