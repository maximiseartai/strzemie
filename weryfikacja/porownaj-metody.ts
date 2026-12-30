/**
 * Porównuje metodę przemieszczeń, ujęcie macierzowe, nośność graniczną i drgania z rachunkiem z samej równowagi i pracy wirtualnej (`metody.py`).
 *
 *   npx tsx weryfikacja/porownaj-metody.ts
 *   npx tsx weryfikacja/porownaj-metody.ts --uklad K013
 *
 * Kod wyjścia: 0 = wszystko w tolerancji, 1 = przekroczenie albo wielkość bez porównania.
 */
import { readFileSync } from 'node:fs';
import { zUklad, type Uklad } from '@strzemie/uklady';
import {
  drgania, mechanizmy, metodaMacierzowa, metodaPrzemieszczen, nosnoscStatyczna, odpowiedz, PRZYCZYNY, przygotujNosnosc, rownaniaPrzemieszczen, silyKoncowe, silyMacierzowe, stalaNosnosc, wszystkiePrzemieszczenia, zredukowany,
  type Masa, type Przyczyna,
} from '@strzemie/metody';

/** Ułamek największej wartości tej wielkości w układzie. */
const TOLERANCJE = {
  'klasycznie: obroty i przesuwy z': 1e-4, 'klasycznie: rᵢₖ z odwróconej podatności': 1e-4, 'klasycznie: M na końcach': 1e-4, 'klasycznie: N': 1e-4,
  'macierzowo: przemieszczenia q': 1e-4, 'macierzowo: M na końcach': 1e-4, 'macierzowo: N': 1e-4,
  'nośność: statyka': 2e-4, 'nośność: najmniejszy mechanizm': 2e-4, 'drgania: częstości': 1e-3, 'drgania: amplituda': 2e-3,
} as const;
type Wielkosc = keyof typeof TOLERANCJE;
type Ruch = 'x' | 'y' | 'fi';

interface Przemieszczen { id: string; stopien: number; uklad: unknown; wspolrzedne: [string, Ruch][]; przyczyny: Record<Przyczyna, { q: number[]; konce: [number, number, number][] }>; podatnosc?: number[][] }
interface Dane {
  numpy: string; scipy: string; klasyczna: Przemieszczen[]; macierzowa: Przemieszczen[];
  graniczna: { id: string; uklad: unknown; nosnosci: [number, number][]; mnoznik: number }[];
  drgania: { id: string; uklad: unknown; masy: Masa[]; omega: number[]; sila: { kierunek: 'x' | 'y'; p: number }; amplituda: number }[];
}
const dane = JSON.parse(readFileSync(new URL('./odniesienie/metody.json', import.meta.url), 'utf8')) as Dane;
const wybrany = process.argv.includes('--uklad') ? process.argv[process.argv.indexOf('--uklad') + 1] : undefined;
const tylko = <T extends { id: string }>(t: readonly T[]): T[] => t.filter((q) => !wybrany || q.id === wybrany);
const wpisy: { wielkosc: Wielkosc; uklad: string; miejsce: string; nasza: number; odniesienie: number; odchylka: number }[] = [];
const dodaj = (wielkosc: Wielkosc, uklad: string, miejsce: string, nasza: number, odniesienie: number, skala: number) => wpisy.push({ wielkosc, uklad, miejsce, nasza, odniesienie, odchylka: Number.isFinite(nasza) ? Math.abs(nasza - odniesienie) / skala : Infinity });
const najwieksza = (t: readonly number[], najmniej: number) => t.reduce((m, v) => Math.max(m, Math.abs(v)), najmniej);

/** Python podaje M na obu końcach i N na początku. */
function porownajKonce(nazwy: [Wielkosc, Wielkosc], z: Przemieszczen, p: Przyczyna, prety: ReturnType<typeof silyKoncowe>['prety']): void {
  const o = z.przyczyny[p].konce;
  const [M, N] = [najwieksza(o.flatMap((k) => [k[0], k[1]]), 1e-3), najwieksza(o.flat(), 1e-3)];
  prety.forEach((k, nr) => {
    dodaj(nazwy[0], z.id, `${p}, pręt ${nr + 1}, początek`, k.M.od, o[nr]![0], M);
    dodaj(nazwy[0], z.id, `${p}, pręt ${nr + 1}, koniec`, k.M.do, o[nr]![1], M);
    dodaj(nazwy[1], z.id, `${p}, pręt ${nr + 1}`, k.N.od, o[nr]![2], N);
  });
}

for (const z of tylko(dane.klasyczna)) {
  const w = metodaPrzemieszczen(zUklad.parse(z.uklad));
  if (!w.ok) { dodaj('klasycznie: obroty i przesuwy z', z.id, w.powod, NaN, 0, 1); continue; }
  const m = w.metoda;
  const numer = m.niewiadome.map((q) => z.wspolrzedne.findIndex(([wezel, ruch]) => wezel === q.wezel && ruch === (q.co === 'obrot' ? 'fi' : q.ruch)));
  for (const p of PRZYCZYNY) {
    const { z: nasze } = rownaniaPrzemieszczen(m, [p]);
    const { q } = z.przyczyny[p];
    // Obroty i przesuwy mają różne jednostki, więc każde porównuje się ze swoimi.
    m.niewiadome.forEach((s, i) => dodaj('klasycznie: obroty i przesuwy z', z.id, `${p}, z${i + 1}`, nasze[i]!, q[numer[i]!]!, najwieksza(q.filter((_, k) => (z.wspolrzedne[k]![1] === 'fi') === (s.co === 'obrot')), 1e-6)));
    porownajKonce(['klasycznie: M na końcach', 'klasycznie: N'], z, p, silyKoncowe(m, [p], nasze).prety);
  }
  if (z.podatnosc && numer.length > 0) {
    const r = odwroc(numer.map((i) => numer.map((k) => z.podatnosc![i]![k]!)));
    m.r.forEach((wiersz, i) => wiersz.forEach((v, k) => dodaj('klasycznie: rᵢₖ z odwróconej podatności', z.id, `r${i + 1}${k + 1}`, v, r[i]![k]!, Math.sqrt(r[i]![i]! * r[k]![k]!))));
  }
}

for (const z of tylko(dane.macierzowa)) {
  const w = metodaMacierzowa(zUklad.parse(z.uklad));
  if (!w.ok) { dodaj('macierzowo: przemieszczenia q', z.id, w.powod, NaN, 0, 1); continue; }
  const m = w.metoda;
  for (const p of PRZYCZYNY) {
    const nasze = wszystkiePrzemieszczenia(m, [p], zredukowany(m, [p]).q);
    const { q } = z.przyczyny[p];
    m.przemieszczenia.forEach((s, i) => {
      const k = z.wspolrzedne.findIndex(([wezel, ruch]) => wezel === s.wezel && ruch === (s.co === 'u' ? 'x' : s.co === 'v' ? 'y' : 'fi'));
      if (k < 0) return;
      dodaj('macierzowo: przemieszczenia q', z.id, `${p}, q${i + 1}`, nasze[i]!, q[k]!, najwieksza(q.filter((_, j) => (z.wspolrzedne[j]![1] === 'fi') === (s.co === 'fi')), 1e-6));
    });
    // Belka bez sił poziomych liczy się bez przesuwów u, więc nie ma w niej N do porównania.
    porownajKonce(['macierzowo: M na końcach', 'macierzowo: N'], z, p, m.rodzaj === 'belka' ? silyMacierzowe(m, [p], nasze).prety.map((k, nr) => ({ ...k, N: { od: z.przyczyny[p].konce[nr]![2], do: 0 } })) : silyMacierzowe(m, [p], nasze).prety);
  }
}

for (const z of tylko(dane.graniczna)) {
  const g = przygotujNosnosc(zUklad.parse(z.uklad), z.nosnosci.map(([dol, gora]) => stalaNosnosc(dol, gora)));
  if (!g.ok) { dodaj('nośność: statyka', z.id, g.powod, NaN, z.mnoznik, 1); continue; }
  dodaj('nośność: statyka', z.id, '', nosnoscStatyczna(g.zadanie)?.mnoznik ?? NaN, z.mnoznik, z.mnoznik);
  dodaj('nośność: najmniejszy mechanizm', z.id, '', mechanizmy(g.zadanie, 40)[0]?.mnoznik ?? NaN, z.mnoznik, z.mnoznik);
}

for (const z of tylko(dane.drgania)) {
  const w = drgania(zUklad.parse(z.uklad) as Uklad, z.masy);
  if (!w.ok) { dodaj('drgania: częstości', z.id, w.powod, NaN, 0, 1); continue; }
  const d = w.drgania;
  z.omega.forEach((o, i) => dodaj('drgania: częstości', z.id, `ω${i + 1} z ${z.omega.length}`, d.postacie[i]?.omega ?? NaN, o, o));
  const s = d.stopnie.findIndex((q) => q.masa === 0 && q.kierunek === z.sila.kierunek);
  dodaj('drgania: amplituda', z.id, `masa 1 ${z.sila.kierunek}`, s < 0 ? NaN : odpowiedz(d, { masa: 0, kierunek: z.sila.kierunek, P: 1, p: z.sila.p })?.A[s] ?? NaN, z.amplituda, Math.abs(z.amplituda));
}

function odwroc(A: number[][]): number[][] {
  const n = A.length;
  const T = A.map((w, i) => [...w, ...w.map((_, k) => Number(i === k))]);
  for (let k = 0; k < n; k++) {
    const p = T.slice(k).reduce((naj, w, i) => (Math.abs(w[k]!) > Math.abs(T[naj]![k]!) ? i + k : naj), k);
    [T[k], T[p]] = [T[p]!, T[k]!];
    const d = T[k]![k]!;
    T[k] = T[k]!.map((v) => v / d);
    T.forEach((w, i) => { if (i !== k) { const c = w[k]!; T[i] = w.map((v, j) => v - c * T[k]![j]!); } });
  }
  return T.map((w) => w.slice(n));
}

console.log(`\nMetody z mechaniki budowli: ${dane.klasyczna.length + dane.macierzowa.length + dane.graniczna.length + dane.drgania.length} układów, numpy ${dane.numpy}, scipy ${dane.scipy}`);
let zle = false;
for (const nazwa of Object.keys(TOLERANCJE) as Wielkosc[]) {
  const w = wpisy.filter((q) => q.wielkosc === nazwa).sort((p, q) => q.odchylka - p.odchylka);
  if (w.length === 0) { zle ||= !wybrany; console.log(`${nazwa.padEnd(42)} BRAK PORÓWNANIA`); continue; }
  const poza = w.filter((q) => q.odchylka > TOLERANCJE[nazwa]);
  if (poza.length > 0) zle = true;
  const jako = (v: number) => `${(v * 100).toFixed(5)}%`;
  console.log([nazwa.padEnd(42), String(w.length).padStart(5), jako(w[0]!.odchylka).padStart(12), `do ${jako(TOLERANCJE[nazwa])}`.padStart(13), String(poza.length).padStart(4), `${w[0]!.uklad} ${w[0]!.miejsce}: ${w[0]!.nasza.toPrecision(6)} i ${w[0]!.odniesienie.toPrecision(6)}`].join('  '));
}
process.exit(zle ? 1 : 0);
