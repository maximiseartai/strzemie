/**
 * Miarka: o ile myli się przewidywanie siły niszczącej i ile z tego da się jeszcze usunąć. Opis: research/21-dokladnosc-przewidywania.md.
 *
 *   npx tsx weryfikacja/laboratorium/miarka/miarka.ts                      wszystkie belki i porównanie z punktem wyjścia
 *   npx tsx weryfikacja/laboratorium/miarka/miarka.ts --grupa zginanie     jeden rodzaj zniszczenia
 *   npx tsx weryfikacja/laboratorium/miarka/miarka.ts --bez 3              do dobierania stałych: bez laboratoriów z części 3
 *   npx tsx weryfikacja/laboratorium/miarka/miarka.ts --tylko 3            do oceny stałych dobranych bez części 3
 *   npx tsx weryfikacja/laboratorium/miarka/miarka.ts --ostateczny <plik>  zbiór odłożony, raz, na samym końcu
 *                                                                        z --polowa B, gdyby połowę A odsłonięto do pracy
 *
 * Kod wyjścia: 0 = policzone, 1 = jakaś belka się nie policzyła, 2 = miarka zmieniona po zamrożeniu.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { z } from 'zod';
import { zBadanie } from './odlozone.ts';
import { GRUPY, ID_GRUP, LICZBA_CZESCI, plikDanych, przygotujBelki, wczytajBelki, type Belka, type IdGrupy } from './dane.ts';
import { cel, granice } from './granica.ts';
import { ocen, porownaj, przedzial, srednia, kwantyl } from './ocena.ts';
import { przewidz } from './przewidywanie.ts';
import { sprawdzSkrot } from './skrot.ts';

const PUNKT_WYJSCIA = new URL('punkt-wyjscia.json', import.meta.url);

const { values: opcje } = parseArgs({
  options: {
    grupa: { type: 'string' }, bez: { type: 'string' }, tylko: { type: 'string' }, ostateczny: { type: 'string' }, polowa: { type: 'string' }, 'zapisz-punkt-wyjscia': { type: 'boolean' },
  },
});

const start = performance.now();
const proc = (v: number, znak = false): string => {
  const t = (100 * v).toFixed(1).replace('-0.0', '0.0').replace('.', ',');
  return `${znak && v > 0 && t !== '0,0' ? '+' : ''}${t}%`;
};
const kol = (t: string | number, n: number): string => String(t).padStart(n);

interface Policzona extends Belka { stosunek: number }

function policz(belki: readonly Belka[]): { policzone: Policzona[]; bledy: string[] } {
  const bledy: string[] = [];
  const policzone = belki.flatMap((b): Policzona[] => {
    try {
      const stosunek = przewidz(b);
      if (!(stosunek > 0 && Number.isFinite(stosunek))) throw new Error(`wynik ${stosunek}`);
      return [{ ...b, stosunek }];
    } catch (e) {
      bledy.push(`${b.badanie.id}: ${e instanceof Error ? e.message : String(e)}`);
      return [];
    }
  });
  return { policzone, bledy };
}

/** Cechy, według których szukamy słabych miejsc modelu. */
const CECHY: { nazwa: string; grupy: readonly IdGrupy[]; wartosc: (b: Belka['badanie']) => number | null }[] = [
  { nazwa: 'wysokość d albo h, mm', grupy: ID_GRUP, wartosc: (b) => b.d ?? b.h },
  { nazwa: 'beton fc, MPa', grupy: ID_GRUP, wartosc: (b) => b.fc_walec },
  { nazwa: 'zbrojenie podłużne, %', grupy: ID_GRUP, wartosc: (b) => (100 * b.As) / (b.b * (b.d ?? b.h!)) },
  { nazwa: 'a/d', grupy: ['zginanie', 'scinanieBezStrzemion', 'scinanieZeStrzemionami'], wartosc: (b) => b.schemat.a_mm && b.d && b.schemat.a_mm / b.d },
  { nazwa: 'strzemiona ρw·fyw, MPa', grupy: ['scinanieZeStrzemionami', 'skrecanie', 'skrecanieSkrzynki', 'skrecanieZlozone'], wartosc: (b) => b.Asw && b.s && b.fyw && (b.Asw / b.s / b.b) * b.fyw },
];

function wedlugCech(grupa: IdGrupy, belki: readonly Policzona[]): void {
  for (const c of CECHY) {
    if (!c.grupy.includes(grupa)) continue;
    const z = belki.flatMap((b) => { const w = c.wartosc(b.badanie); return w === null ? [] : [{ w, s: b.stosunek }]; });
    if (z.length < 9) continue;
    const progi = [1 / 3, 2 / 3].map((p) => kwantyl(z.map((x) => x.w), p));
    const zapis = (v: number) => (v >= 20 ? v.toFixed(0) : v.toFixed(2)).replace('.', ',');
    const czesci = [z.filter((x) => x.w <= progi[0]!), z.filter((x) => x.w > progi[0]! && x.w <= progi[1]!), z.filter((x) => x.w > progi[1]!)].filter((x) => x.length > 0);
    console.log(`    ${c.nazwa.padEnd(24)}${czesci.map((x) => {
      const o = ocen(x.map((y) => y.s));
      return `${zapis(Math.min(...x.map((y) => y.w)))}–${zapis(Math.max(...x.map((y) => y.w)))}: ${proc(o.blad)} (${proc(o.przesuniecie, true)}, ${x.length})`.padEnd(36);
    }).join('')}`);
  }
}

function raport(policzone: readonly Policzona[], pominiete: ReadonlyMap<IdGrupy, number>, punkt: ReadonlyMap<string, number> | null, zGranica: ReturnType<typeof granice>): void {
  const grupy = ID_GRUP.filter((g) => policzone.some((b) => b.grupa === g));
  console.log(`\n${'Rodzaj zniszczenia'.padEnd(36)}${['belek', 'pomin.', 'lab.', 'błąd', 'przedział 95%', 'przesun.', 'rozrzut', 'w 5%', 'w 10%', 'w 20%', 'niebezp.', 'granica', 'cel'].map((t, i) => kol(t, i === 4 ? 15 : 9)).join('')}`);
  for (const g of grupy) {
    const b = policzone.filter((x) => x.grupa === g);
    const o = ocen(b.map((x) => x.stosunek));
    const [od, do_] = przedzial(b.map((x) => Math.abs(x.stosunek - 1)), b.map((x) => x.laboratorium));
    const gr = zGranica[g];
    console.log(`${GRUPY[g].padEnd(36)}${kol(b.length, 9)}${kol(pominiete.get(g) ?? 0, 9)}${kol(new Set(b.map((x) => x.laboratorium)).size, 9)}${kol(proc(o.blad), 9)}${kol(`${proc(od)}–${proc(do_)}`, 15)}${kol(proc(o.przesuniecie, true), 9)}${kol(proc(o.rozrzut), 9)}${kol(proc(o.w5), 9)}${kol(proc(o.w10), 9)}${kol(proc(o.w20), 9)}${kol(proc(o.niebezpieczne, true), 9)}${kol(proc(gr.doskonaly.blad), 9)}${kol(proc(cel(gr)), 9)}`);
  }

  console.log('\nGranica: takie same belki zbadane kilka razy i model, który by znał prawdę');
  for (const g of grupy) {
    const { grup, belek, serii, rozrzut, od, do: do_, doskonaly: d, bladOd, bladDo, bladZBetonem, zastepcza } = zGranica[g];
    console.log(`  ${GRUPY[g].padEnd(36)}grup ${kol(grup, 3)}, belek ${kol(belek, 3)}, serii ${kol(serii, 2)}  rozrzut ${proc(rozrzut)} (${proc(od)}–${proc(do_)})  błąd ${proc(d.blad)} (${proc(bladOd)}–${proc(bladDo)}), z błędem betonu ${proc(bladZBetonem)}  w 5% ${proc(d.w5)}, w 10% ${proc(d.w10)}, w 20% ${proc(d.w20)}${zastepcza ? `  pożyczona: ${GRUPY[zastepcza]}` : ''}`);
  }

  console.log('\nŚredni błąd w częściach, każda z innych laboratoriów');
  for (const g of grupy) {
    const b = policzone.filter((x) => x.grupa === g);
    const czesci = Array.from({ length: LICZBA_CZESCI }, (_, i) => b.filter((x) => x.czesc === i + 1));
    const laby = [...Map.groupBy(b, (x) => x.laboratorium).values()].map((x) => srednia(x.map((y) => Math.abs(y.stosunek - 1))));
    console.log(`  ${GRUPY[g].padEnd(36)}${czesci.map((x) => kol(x.length ? `${proc(srednia(x.map((y) => Math.abs(y.stosunek - 1))))} (${x.length})` : 'brak', 14)).join('')}   każde laboratorium tak samo ważne: ${proc(srednia(laby))}`);
  }

  console.log('\nBłąd według cech: zakres, średni błąd, w nawiasie przesunięcie i liczba belek');
  for (const g of grupy) {
    console.log(`  ${GRUPY[g]}`);
    wedlugCech(g, policzone.filter((x) => x.grupa === g));
  }

  if (!punkt) return;
  console.log('\nZmiana średniego błędu wobec punktu wyjścia, w punktach procentowych');
  for (const g of grupy) {
    const b = policzone.filter((x) => x.grupa === g && punkt.has(x.badanie.id));
    const p = porownaj(b.map((x) => punkt.get(x.badanie.id)!), b.map((x) => x.stosunek), b.map((x) => x.laboratorium));
    console.log(`  ${GRUPY[g].padEnd(36)}${kol(proc(p.zmiana, true), 9)}  (${proc(p.od, true)} do ${proc(p.do, true)})  ${p.werdykt}`);
  }
}

/** Zbiór odłożony liczy się tylko wtedy, gdy plik jest dokładnie tym, którego skrót leży w repozytorium. */
function odlozone(sciezka: string, polowa: string | undefined): Belka[] {
  const tresc = readFileSync(sciezka);
  const { sha256 } = z.object({ sha256: z.string() }).parse(JSON.parse(readFileSync(plikDanych('zbior-zapieczetowany.json'), 'utf8')));
  if (createHash('sha256').update(tresc).digest('hex') !== sha256) throw new Error('To nie jest zbiór odłożony: skrót pliku się nie zgadza.');
  if (polowa !== undefined && polowa !== 'A' && polowa !== 'B') throw new Error('Połowa to A albo B.');
  const dane: unknown = JSON.parse(tresc.toString('utf8'));
  const polowy = z.object({ belki: z.array(z.object({ polowa: z.enum(['A', 'B']) })) }).parse(dane).belki;
  const { belki } = z.object({ belki: z.array(zBadanie) }).parse(dane);
  return przygotujBelki(belki.filter((_, i) => polowa === undefined || polowy[i]!.polowa === polowa), new Set());
}

const numerCzesci = (t: string | undefined): number | null => {
  if (t === undefined) return null;
  const n = Number(t);
  if (!Number.isInteger(n) || n < 1 || n > LICZBA_CZESCI) throw new Error(`Część to liczba od 1 do ${LICZBA_CZESCI}, a nie „${t}”.`);
  return n;
};
const [bez, tylko] = [numerCzesci(opcje.bez), numerCzesci(opcje.tylko)];
if (opcje.grupa !== undefined && !(opcje.grupa in GRUPY)) throw new Error(`Nieznany rodzaj „${opcje.grupa}”. Są: ${ID_GRUP.join(', ')}.`);

const jawne = wczytajBelki();
const wybrane = (opcje.ostateczny ? odlozone(opcje.ostateczny, opcje.polowa) : jawne.belki)
  .filter((b) => (opcje.grupa === undefined || b.grupa === opcje.grupa) && (bez === null || b.czesc !== bez) && (tylko === null || b.czesc === tylko));
const { policzone, bledy } = policz(wybrane);
const punkt = existsSync(PUNKT_WYJSCIA) && !opcje.ostateczny
  ? new Map(Object.entries(z.record(z.string(), z.number()).parse(JSON.parse(readFileSync(PUNKT_WYJSCIA, 'utf8'))))) : null;

const skrot = sprawdzSkrot();
console.log(`Miarka ${skrot.zgodny ? 'zamrożona' : 'ZMIENIONA PO ZAMROŻENIU, wyniki się nie liczą'}, skrót ${skrot.jest.slice(0, 16)}`);
raport(policzone, opcje.ostateczny ? new Map() : jawne.pominiete, punkt, granice(jawne.belki));
console.log(`\nPoliczone belki: ${policzone.length} z ${wybrane.length}. Nieudane: ${bledy.length}. Poprawek danych: ${jawne.poprawek}. Czas: ${((performance.now() - start) / 1000).toFixed(1).replace('.', ',')} s.`);
for (const b of bledy.slice(0, 20)) console.log(`  nie policzono ${b}`);

if (opcje['zapisz-punkt-wyjscia']) {
  writeFileSync(PUNKT_WYJSCIA, `${JSON.stringify(Object.fromEntries(policzone.map((b) => [b.badanie.id, Number(b.stosunek.toFixed(5))])), null, 0).replaceAll(',', ',\n')}\n`);
}
process.exitCode = !skrot.zgodny ? 2 : bledy.length > 0 ? 1 : 0;
