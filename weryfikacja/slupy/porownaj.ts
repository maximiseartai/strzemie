/**
 * Porównuje słupy z structuralcodes i concreteproperties, a siłę krytyczną i drugi rząd z OpenSees (`slupy.py`).
 *
 *   npx tsx weryfikacja/slupy/porownaj.ts
 *   npx tsx weryfikacja/slupy/porownaj.ts --id S017
 *
 * Kod wyjścia: 0 = wszystko w tolerancji, 1 = przekroczenie albo wielkość bez porównania.
 */
import { readFileSync } from 'node:fs';
import { betonKlasy, geometriaSlupa, materialySlupa, najwiekszaSila, nosnoscPrzySile, PARAMETRY_PL, stalGatunku, type KlasaBetonu, type PretySlupa, type PrzekrojSlupa } from '../../pakiety/silnik/src/index.ts';
import { graniceOsiowe } from '../../pakiety/silnik/src/przekroj/ukosnie.ts';
import { wczytajUklad } from '../../pakiety/dokumenty/src/index.ts';
import { drugiRzad, policzUklad, wStacjach, wyboczenie } from '../../pakiety/uklady/src/index.ts';

/** Ustalone przed pierwszym porównaniem. Nośność tak jak M_Rd belki w `../porownaj.ts`, reszta ze zbieżności podziału prętów w OpenSees. */
const TOLERANCJE = {
  'M przy danym N, kierunki główne': 0.005, 'M przy danym N, ukośnie': 0.005, 'największa siła ściskająca': 0.001, 'M przy danym N, drugi program': 0.01, 'M przy danym N, włókna': 0.01,
  'mnożnik krytyczny': 0.002, 'przesunięcia w drugim rzędzie': 0.005, 'momenty w drugim rzędzie': 0.005,
} as const;
type Wielkosc = keyof typeof TOLERANCJE;
type Punkt = [N: number, M: number, Mbok: number];
interface Slup { id: string; beton: KlasaBetonu; otulina: number; strzemie: number; przekroj: PrzekrojSlupa; prety: PretySlupa; katy: number[]; sc: Punkt[][]; cp: Punkt[]; wlokna?: Punkt[] }
interface Rama { id: string; uklad: unknown; krytyczny: number; mnoznik: number; ruch: number[][]; momenty: [number[], number[]][] }

interface Odniesienie<Wiersz> { biblioteki: Record<string, string>; dane: Wiersz[] }

const tresc = (plik: string): string => readFileSync(new URL(plik, import.meta.url), 'utf8');

const slupy: Odniesienie<Slup> = JSON.parse(tresc('./slupy.json'));

const ramy: Odniesienie<Rama> = JSON.parse(tresc('./ramy.json'));

const wybrany = process.argv.includes('--id') ? process.argv[process.argv.indexOf('--id') + 1] : undefined;
const pasuje = (q: { id: string }) => !wybrany || q.id === wybrany;
const wpisy: { wielkosc: Wielkosc; id: string; miejsce: string; silnik: number; odniesienie: number; odchylka: number }[] = [];
const dodaj = (wielkosc: Wielkosc, id: string, miejsce: string, silnik: number, odniesienie: number, skala = Math.abs(odniesienie)) =>
  wpisy.push({ wielkosc, id, miejsce, silnik, odniesienie, odchylka: Number.isFinite(silnik) ? Math.abs(silnik - odniesienie) / skala : Infinity });

for (const s of slupy.dane.filter(pasuje)) {
  const g = geometriaSlupa({ przekroj: s.przekroj, zbrojenie: { otulina: s.otulina, prety: s.prety, strzemiona: { srednica: s.strzemie, rozstaw: 200, rozstawPrzyKoncach: 100, spinki: true } } });
  const m = materialySlupa({ beton: betonKlasy(s.beton), stal: stalGatunku('B500B'), parametry: PARAMETRY_PL }, 'trwala');
  const skala = Math.max(...s.sc.flat().map(([, M, B]) => Math.hypot(M, B)));
  const [Nmax, Nmin] = [najwiekszaSila(g, m), najwiekszaSila(g, m, 'rozciaganie')];
  const { fck } = betonKlasy(s.beton);
  const porownaj = (wielkosc: Wielkosc, miejsce: string, [N, M, B]: Punkt) => {
    // Na końcach krzywej moment jest zerem albo resztką. Przy różnych prętach po obu stronach krzywa za `Nmax` i `Nmin` nie obejmuje już zerowego momentu,
    // więc prosta w danym kierunku przecina ją dwa razy i nie ma jednej odpowiedzi.
    if (N > 0.995 * Nmax || N < -0.995 * Nmin) return;
    const { MRd, stan } = nosnoscPrzySile(g, m, N, M, B);
    // Biblioteka ogranicza skrócenie całego przekroju do 2‰ także w betonie powyżej C50/60, a tablica 3.1 daje tam więcej.
    if (fck > 50 && stan && stan.t > 1 && wielkosc !== 'M przy danym N, drugi program') return;
    dodaj(wielkosc, s.id, `${miejsce} N = ${N}`, MRd, Math.hypot(M, B), skala);
  };
  // Przy różnych prętach największa siła wypada przy lekko przechylonych odkształceniach, a silnik kończy krzywą na równomiernym ściskaniu.
  if (fck <= 50 && g.symetria.pion && g.symetria.bok) dodaj('największa siła ściskająca', s.id, '', -graniceOsiowe(g.ukosny, m).sciskanie.N / 1e3, Math.max(...s.sc.flat().map((p) => p[0])));
  s.sc.forEach((krzywa, i) => krzywa.forEach((p) => porownaj(i < 4 ? 'M przy danym N, kierunki główne' : 'M przy danym N, ukośnie', `kąt ${s.katy[i]},`, p)));
  s.cp.forEach((p) => porownaj('M przy danym N, drugi program', '', p));
  s.wlokna?.forEach((p) => porownaj('M przy danym N, włókna', '', p));
}

for (const r of ramy.dane.filter(pasuje)) {
  const wynik = policzUklad(wczytajUklad(r.uklad));
  if (!wynik.ok) throw new Error(`${r.id}: ${wynik.uwagi[0]!.tresc}`);
  dodaj('mnożnik krytyczny', r.id, '', wyboczenie(wynik, undefined, { elementy: [], postac: false }).mnoznik ?? NaN, r.krytyczny);
  const d = drugiRzad(wynik, wynik.stany.map(() => r.mnoznik));
  if (!d.ok) { dodaj('przesunięcia w drugim rzędzie', r.id, d.uwagi[0]!.tresc, NaN, 1); continue; }
  const skala = Math.max(...r.ruch.map((q) => Math.hypot(q[0]!, q[1]!, q[2]!)));
  r.ruch.forEach((q, w) => q.slice(0, 3).forEach((v, k) => dodaj('przesunięcia w drugim rzędzie', r.id, `węzeł ${w}, ${k}`, d.stan.ruch[6 * w + k]!, v, skala)));
  const M0 = Math.max(...r.momenty.flat(2).map(Math.abs));
  r.momenty.forEach(([M, B], p) => {
    const { L } = wynik.model.prety[p]!;
    const x = M.map((_, i) => (L * i) / (M.length - 1));
    const granice = d.wynik.obciazenia.granice[p]!;
    const { sily } = wStacjach(d.wynik, d.stan, p, Float64Array.from(x), Int32Array.from(x, (t) => { let j = 0; while (j < granice.length - 2 && t > granice[j + 1]!) j++; return j; }));
    M.forEach((v, i) => dodaj('momenty w drugim rzędzie', r.id, `pręt ${p}, x = ${x[i]!.toFixed(2)}`, sily.M[i]!, v, M0));
    B.forEach((v, i) => dodaj('momenty w drugim rzędzie', r.id, `pręt ${p} w bok, x = ${x[i]!.toFixed(2)}`, sily.bok.M[i]!, v, M0));
  });
}

console.log(`\nSłupy: ${slupy.dane.length} przekrojów i ${ramy.dane.length} układów`);
console.log(Object.entries({ ...slupy.biblioteki, ...ramy.biblioteki }).map(([k, v]) => `${k} ${v}`).join(', '));
let zle = false;
for (const nazwa of Object.keys(TOLERANCJE) as Wielkosc[]) {
  const w = wpisy.filter((q) => q.wielkosc === nazwa).sort((p, q) => q.odchylka - p.odchylka);
  if (w.length === 0) { if (!wybrany) { zle = true; console.log(`${nazwa.padEnd(34)} BRAK PORÓWNANIA`); } continue; }
  const poza = w.filter((q) => !(q.odchylka <= TOLERANCJE[nazwa]));
  if (poza.length > 0) zle = true;
  const jako = (v: number) => `${(v * 100).toFixed(4)}%`;
  console.log([nazwa.padEnd(34), String(w.length).padStart(6), jako(w[0]!.odchylka).padStart(11), `do ${jako(TOLERANCJE[nazwa])}`.padStart(13), String(poza.length).padStart(5), `${w[0]!.id} ${w[0]!.miejsce}`].join('  '));
  for (const q of poza.slice(0, 5)) console.log(`      poza: ${q.id} ${q.miejsce}: silnik ${q.silnik.toPrecision(6)}, odniesienie ${q.odniesienie.toPrecision(6)}`);
}
console.log(zle ? '\nNIEZGODNE' : '\nZGODNE');
process.exit(zle ? 1 : 0);
