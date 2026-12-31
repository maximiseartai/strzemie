/**
 * Porównuje belki zginane w dwóch płaszczyznach i wzdłuż z PyNite, structuralcodes, concreteproperties i sectionproperties (`przestrzenne.py`).
 *
 *   npx tsx weryfikacja/porownaj-przestrzenne.ts
 *   npx tsx weryfikacja/porownaj-przestrzenne.ts --belka P013
 *
 * Kod wyjścia: 0 = wszystko w tolerancji, 1 = przekroczenie albo wielkość bez porównania.
 */
import { readFileSync } from 'node:fs';
import { analizuj, zbudujModel, zProjekt, type Analiza, type Projekt, uginaSieOdScinania } from '@strzemie/silnik';
import { odczytaj } from './porownaj.ts';

/** Ułamek wartości największej w belce (statyka, ugięcia) albo wartości odniesienia. Ustalone przed pierwszym porównaniem, jak w `porownaj.ts`. */
const TOLERANCJE = {
  'położenie prętów': 0.01,
  M: 0.001, V: 0.001, N: 0.001, T: 0.001, 'M w bok': 0.001, 'V w bok': 0.001,
  'reakcje w pionie': 0.001, 'reakcje w bok': 0.001, 'reakcje wzdłuż': 0.001, 'reakcje skrętne': 0.001,
  'ugięcie bez rys': 0.01, 'ugięcie w bok bez rys': 0.01,
  // Silnik łączy punkty krzywej odcinkami po bezpiecznej stronie, do 0,8% bez siły podłużnej i do 1,5% z nią.
  'nośność M-M_bok, N = 0': 0.01, 'nośność M-M_bok z N': 0.02,
  'σ stali przez rysę': 0.02,
  // Silnik ma wzory zamknięte na środek ścinania, odniesienie metodę elementów skończonych. Ułamek wysokości przekroju.
  'środek ścinania': 0.02,
} as const;
type Wielkosc = keyof typeof TOLERANCJE;

type Punkt = [M: number, Mbok: number];
interface Belka {
  id: string;
  rodzaj: 'statyka' | 'bez rys' | 'z rysami' | 'nosnosc';
  projekt: Projekt;
  prety: [y: number, z: number][];
  x: number[];
  statyka: Record<'M' | 'V' | 'N' | 'T' | 'Mbok' | 'Vbok', number[]> & { ugiecie?: number[]; ugiecieBok?: number[]; reakcje: Record<'R' | 'Rbok' | 'wzdluz' | 'T', number>[] };
  krzywe: { N: number; punkty: Punkt[] }[];
  rysa?: { x: number; stal: number; beton: number };
  srodekScinania?: number;
}

const wpisy: { wielkosc: Wielkosc; belka: string; miejsce: string; silnik: number; odniesienie: number; odchylka: number }[] = [];

/** Długość promienia od zera do wielokąta w kierunku punktu, podzielona przez odległość punktu. Wielokąt wypukły dookoła zera. */
function doWielokata(wielokat: readonly (readonly [number, number])[], [M, B]: Punkt): number {
  let najdalej = 0;
  wielokat.forEach(([a, b], i) => {
    const [c, d] = wielokat[(i + 1) % wielokat.length]!;
    const wyzn = M * (d - b) - B * (c - a);
    if (Math.abs(wyzn) < 1e-12) return;
    const t = (B * a - M * b) / wyzn;
    const u = (a * (d - b) - b * (c - a)) / wyzn;
    if (t >= -1e-9 && t <= 1 + 1e-9 && u > najdalej) najdalej = u;
  });
  return najdalej;
}

function porownaj(b: Belka, znakT: 1 | -1): void {
  const dodaj = (wielkosc: Wielkosc, miejsce: string, silnik: number, odniesienie: number, skala: number) =>
    wpisy.push({ wielkosc, belka: b.id, miejsce, silnik, odniesienie, odchylka: Number.isFinite(silnik) ? Math.abs(silnik - odniesienie) / skala : Infinity });
  const w = analizuj(zProjekt.parse(b.projekt), { betonPo28Dniach: true, pelzanieLiniowe: true });
  if (!w.ok) throw new Error(`${b.id}: ${w.uwagi.map((u) => u.tresc).join(' ')}`);
  const a: Analiza = w.analiza;
  const { sily, ugiecie, bok, sigmaPretow } = a.stany.teraz;
  const zera = new Float64Array(a.x.length);
  const pola = [
    ['M', sily.M, b.statyka.M], ['V', sily.V, b.statyka.V], ['N', sily.N ?? zera, b.statyka.N], ['T', sily.T.map((v) => v * znakT), b.statyka.T],
    ['M w bok', sily.bok?.M ?? zera, b.statyka.Mbok], ['V w bok', sily.bok?.V ?? zera, b.statyka.Vbok],
    ['ugięcie bez rys', ugiecie, b.statyka.ugiecie], ['ugięcie w bok bez rys', bok?.ugiecie ?? zera, b.statyka.ugiecieBok],
  ] as const;
  // Małą składową odnosimy do wypadkowej, bo to ona decyduje o belce.
  const najwieksza = (t: readonly number[] | undefined) => Math.max(0, ...(t ?? []).map(Math.abs));
  const skale: Partial<Record<Wielkosc, number>> = {
    M: Math.max(najwieksza(b.statyka.M), najwieksza(b.statyka.Mbok)), V: Math.max(najwieksza(b.statyka.V), najwieksza(b.statyka.Vbok)),
    'ugięcie bez rys': Math.max(najwieksza(b.statyka.ugiecie), najwieksza(b.statyka.ugiecieBok)),
  };
  Object.assign(skale, { 'M w bok': skale.M, 'V w bok': skale.V, 'ugięcie w bok bez rys': skale['ugięcie bez rys'] });
  for (const [nazwa, silnik, odniesienie] of pola) {
    if (!odniesienie) continue;
    const skala = skale[nazwa] ?? najwieksza(odniesienie);
    if (skala < 1e-3) { dodaj(nazwa, 'cała belka', najwieksza(Array.from(silnik)), 0, 1); continue; }
    b.x.forEach((x, i) => dodaj(nazwa, `x=${x.toFixed(2)}`, odczytaj(a.x, silnik, x, null), odniesienie[i]!, skala));
  }
  const reakcje = [['reakcje w pionie', 'R'], ['reakcje w bok', 'Rbok'], ['reakcje wzdłuż', 'wzdluz'], ['reakcje skrętne', 'T']] as const;
  for (const [nazwa, pole] of reakcje) {
    const skala = Math.max(1, ...b.statyka.reakcje.map((r) => Math.abs(r[pole])));
    b.statyka.reakcje.forEach((r, i) => {
      const s = a.reakcje.teraz[i]!;
      const v = { R: s.R, Rbok: s.bok?.R ?? 0, wzdluz: s.wzdluz ?? 0, T: Math.abs(s.T) }[pole];
      dodaj(nazwa, `podpora ${s.idPodpory}`, v, pole === 'T' ? Math.abs(r.T) : r[pole], skala);
    });
  }

  const { sekcje, geometria } = zbudujModel(zProjekt.parse(b.projekt));
  if (b.srodekScinania !== undefined) dodaj('środek ścinania', b.projekt.przekroj.ksztalt, geometria.yScinania, b.srodekScinania, geometria.h);
  b.prety.forEach(([y, z], i) => {
    const najblizej = Math.min(...sekcje[0]!.prety.map((p) => Math.hypot(p.y - y, p.z - z)));
    dodaj('położenie prętów', `pręt ${i}`, najblizej, 0, 1);
  });
  for (const { N, punkty } of b.krzywe) {
    const nazwa: Wielkosc = N === 0 ? 'nośność M-M_bok, N = 0' : 'nośność M-M_bok z N';
    const krzywa = (a.krzywe ?? []).filter((k) => k.sekcja === 0).reduce<{ N: number; punkty: Punkt[] } | null>((n, k) => (!n || Math.abs(k.N - N) < Math.abs(n.N - N) ? k : n), null);
    if (!krzywa || Math.abs(krzywa.N - N) > 1e-3 * Math.abs(N) + 1e-6) { dodaj(nazwa, `N = ${N.toFixed(1)}`, NaN, N, 1); continue; }
    punkty.forEach((p, i) => dodaj(nazwa, `N = ${N.toFixed(0)}, kierunek ${((Math.atan2(p[1], p[0]) * 180) / Math.PI).toFixed(0)}°, punkt ${i}`, doWielokata(krzywa.punkty, p), 1, 1));
  }
  if (b.rysa) {
    const { x, stal } = b.rysa;
    dodaj('σ stali przez rysę', `x=${x.toFixed(2)}`, Math.max(...sigmaPretow.map((t) => odczytaj(a.x, t, x, null)).filter((v) => !Number.isNaN(v))), stal, stal);
  }
}

const wybrana = process.argv.includes('--belka') ? process.argv[process.argv.indexOf('--belka') + 1] : undefined;
const { belki } = JSON.parse(readFileSync(new URL('./odniesienie/przestrzenne.json', import.meta.url), 'utf8')) as { belki: Belka[] };
// Kontrakt nie ustala znaku T, więc przyjmujemy jeden wspólny dla całego zestawu.
const zgodnosc = belki.reduce((s, b) => {
  const w = analizuj(zProjekt.parse(b.projekt));
  return w.ok ? s + b.x.reduce((t, x, i) => t + odczytaj(w.analiza.x, w.analiza.stany.teraz.sily.T, x, null) * b.statyka.T[i]!, 0) : s;
}, 0);
const krotkie = belki.filter((b) => uginaSieOdScinania(zbudujModel(zProjekt.parse(b.projekt))));

for (const b of belki) if ((!wybrana || b.id === wybrana) && !krotkie.includes(b)) porownaj(b, zgodnosc < 0 ? -1 : 1);

let zle = false;
console.log(`\nBelki przestrzenne: ${belki.length - krotkie.length}, bez krótkich jak tarcza (${krotkie.map((b) => b.id).join(', ') || 'żadnej'}, sprawdza je tarcze.py), PyNite, structuralcodes, concreteproperties i sectionproperties`);
for (const nazwa of Object.keys(TOLERANCJE) as Wielkosc[]) {
  const w = wpisy.filter((q) => q.wielkosc === nazwa).sort((p, q) => q.odchylka - p.odchylka);
  const poza = w.filter((q) => q.odchylka > TOLERANCJE[nazwa]);
  if (poza.length > 0 || (w.length === 0 && !wybrana)) zle = true;
  const jako = (v: number) => (nazwa === 'położenie prętów' ? `${v.toFixed(3)} mm` : `${(v * 100).toFixed(3)}%`);
  console.log([nazwa.padEnd(24), String(w.length).padStart(5), (w[0] ? jako(w[0].odchylka) : 'BRAK').padStart(10), `do ${jako(TOLERANCJE[nazwa])}`.padStart(12), String(poza.length).padStart(4), w[0] ? `${w[0].belka} ${w[0].miejsce}` : ''].join('  '));
  for (const q of poza.slice(0, 6)) console.log(`      poza: ${q.belka} ${q.miejsce}: silnik ${q.silnik.toPrecision(5)}, odniesienie ${q.odniesienie.toPrecision(5)}`);
}
console.log(zle ? '\nNIEZGODNE' : '\nZGODNE');
process.exit(zle ? 1 : 0);
