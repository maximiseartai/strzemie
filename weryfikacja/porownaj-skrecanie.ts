/**
 * Porównuje naprężenia od skręcania w przekrojach z klocków z rozwiązaniami zamkniętymi i z siatką trójkątów (`skrecanie.py`).
 *
 *   npx tsx weryfikacja/porownaj-skrecanie.ts
 *
 * Kod wyjścia: 0 = wszystko w tolerancji, 1 = przekroczenie albo przekrój bez porównania.
 */
import { readFileSync } from 'node:fs';
import { poleKlockow, przekrojKlockow, skrecanieKlockow, zKlocek } from '@strzemie/silnik';

/** Ułamek największego naprężenia w przekroju, a dla J ułamek wartości. */
const TOLERANCJE = { wzór: { tau: 0.004, J: 0.002 }, siatka: { tau: 0.01, J: 0.01 } } as const;
interface Zadanie { id: string; rodzaj: keyof typeof TOLERANCJE; klocki: unknown[]; J: number; punkty: [number, number, number, number][] }
const zadania = JSON.parse(readFileSync(new URL('./odniesienie/skrecanie.json', import.meta.url), 'utf8')) as Zadanie[];

const wpisy = zadania.flatMap((z) => {
  const p = przekrojKlockow(z.klocki.map((k) => zKlocek.parse(k)));
  const s = p && skrecanieKlockow(p);
  if (!p || !s) return [{ rodzaj: z.rodzaj, co: 'tau' as const, opis: `${z.id}: brak wyniku`, odchylka: Infinity }];
  const pole = poleKlockow(p, { N: 0, M: 0, Mbok: 0, V: 0, Vbok: 0, Ms: 1 });
  const naj = Math.max(...z.punkty.map(([, , tx, ty]) => Math.hypot(tx, ty)));
  return [
    { rodzaj: z.rodzaj, co: 'J' as const, opis: `${z.id}: ${s.J.toPrecision(6)} i ${z.J.toPrecision(6)}`, odchylka: Math.abs(s.J / z.J - 1) },
    ...z.punkty.map(([x, y, tx, ty]) => {
      const t = pole({ x, y })?.tau;
      return { rodzaj: z.rodzaj, co: 'tau' as const, opis: `${z.id} (${x.toFixed(1)}; ${y.toFixed(1)}): ${t?.x?.toFixed(3)}, ${t?.y?.toFixed(3)} i ${tx.toFixed(3)}, ${ty.toFixed(3)} MPa`, odchylka: t ? Math.hypot(t.x! - tx, t.y! - ty) / naj : Infinity };
    }),
  ];
});
console.log(`\nSkręcanie przekrojów z klocków: ${zadania.length} przekrojów`);
let zle = false;
for (const rodzaj of ['wzór', 'siatka'] as const) for (const co of ['tau', 'J'] as const) {
  const w = wpisy.filter((q) => q.rodzaj === rodzaj && q.co === co);
  const naj = w.reduce((a, b) => (b.odchylka > a.odchylka ? b : a));
  zle ||= naj.odchylka > TOLERANCJE[rodzaj][co];
  console.log(`${rodzaj.padEnd(7)} ${co.padEnd(4)} ${String(w.length).padStart(4)}  ${(100 * naj.odchylka).toFixed(3)}%  do ${100 * TOLERANCJE[rodzaj][co]}%  ${naj.opis}`);
}
process.exit(zle ? 1 : 0);
