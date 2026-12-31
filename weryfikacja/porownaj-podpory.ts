/**
 * Porównuje wszystkie rodzaje podpór i przeguby z PyNite, a wykrywanie układów, które nie stoją, z rzędem macierzy więzi (`podpory.py`).
 *
 *   npx tsx weryfikacja/porownaj-podpory.ts
 *   npx tsx weryfikacja/porownaj-podpory.ts --belka S013
 *
 * Kod wyjścia: 0 = wszystko w tolerancji, 1 = przekroczenie albo wielkość bez porównania.
 */
import { readFileSync } from 'node:fs';
import { analizuj, przypadkiPodstawowe, ukladStatyczny, zbudujModel, zlozStan, zProjekt, uginaSieOdScinania } from '@strzemie/silnik';
import { odczytaj } from './porownaj.ts';

/** Ułamek największej wartości w belce. Ustalone przed pierwszym porównaniem, tak jak w `porownaj.ts`. */
const TOLERANCJE = {
  M: 0.001, V: 0.001, N: 0.001, 'ugięcie': 0.001, 'reakcje w pionie': 0.001, 'moment podpory': 0.001, 'reakcje wzdłuż': 0.001,
  // Liczby całkowite i słowa muszą się zgadzać dokładnie.
  'stopień niewyznaczalności': 0, 'rozpoznany mechanizm': 0, 'brakujące więzi': 0, 'układ chwiejny': 0,
} as const;
type Wielkosc = keyof typeof TOLERANCJE;

type Statyka = Record<'M' | 'V' | 'N' | 'w', number[]> & { reakcje: Record<'R' | 'M' | 'wzdluz', number>[] };

interface Dane {
  EI: number;
  EA: number;
  stoja: {
    id: string; stopien: number; projekt: unknown; x: number[]; strona: ('L' | 'P' | '')[];
    statyka: Statyka;
    zeScinaniem: Statyka | null;
  }[];
  leza: { id: string; brakuje: number; chwiejny: boolean; projekt: unknown }[];
}

const dane = JSON.parse(readFileSync(new URL('./odniesienie/podpory.json', import.meta.url), 'utf8')) as Dane;
const wybrana = process.argv.includes('--belka') ? process.argv[process.argv.indexOf('--belka') + 1] : undefined;
const wpisy: { wielkosc: Wielkosc; belka: string; miejsce: string; silnik: number; odniesienie: number; odchylka: number }[] = [];
const dodaj = (wielkosc: Wielkosc, belka: string, miejsce: string, silnik: number, odniesienie: number, skala = 1) =>
  wpisy.push({ wielkosc, belka, miejsce, silnik, odniesienie, odchylka: Number.isFinite(silnik) ? Math.abs(silnik - odniesienie) / skala : Infinity });
const najwieksza = (...t: number[][]) => Math.max(1e-6, ...t.flat().map(Math.abs));

let zeScinaniem = 0;

for (const b of dane.stoja.filter((q) => !wybrana || q.id === wybrana)) {
  const projekt = zProjekt.parse(b.projekt);
  const model = zbudujModel(projekt);
  const przypadki = przypadkiPodstawowe(model);
  if (!przypadki.ok) {
    dodaj('rozpoznany mechanizm', b.id, przypadki.blad.opis, 1, 0);
    continue;
  }
  dodaj('rozpoznany mechanizm', b.id, 'stoi', 0, 0);
  dodaj('stopień niewyznaczalności', b.id, '', ukladStatyczny(projekt).stopien, b.stopien);
  const { sily, ugiecie, reakcje } = zlozStan(przypadki.wartosc, new Float64Array(przypadki.wartosc.length).fill(1));
  const s = uginaSieOdScinania(model) ? b.zeScinaniem : b.statyka;

  if (!s) throw new Error(`${b.id}: belka krótka jak tarcza, a podpory.py nie policzyło jej ze ścinaniem.`);

  if (s === b.zeScinaniem) zeScinaniem++;
  // Skalą sił jest też moment na metr belki, żeby wartość bliska zeru nie była dzielona przez drugą bliską zeru.
  const L = projekt.belka.dlugosc;
  const skalaV = najwieksza(s.V, s.reakcje.map((r) => r.R), [najwieksza(s.M) / L]);
  const skale = { M: najwieksza(s.M, [skalaV * 0.1]), V: skalaV, N: najwieksza(s.N, s.reakcje.map((r) => r.wzdluz)), w: najwieksza(s.w) };
  b.x.forEach((x, i) => {
    const strona = b.strona[i] || null;
    const miejsce = `x=${x.toFixed(2)}${strona ?? ''}`;
    dodaj('M', b.id, miejsce, odczytaj(model.x, sily.M, x, strona), s.M[i]!, skale.M);
    dodaj('V', b.id, miejsce, odczytaj(model.x, sily.V, x, strona), s.V[i]!, skale.V);
    dodaj('ugięcie', b.id, miejsce, odczytaj(model.x, ugiecie, x, strona), s.w[i]!, skale.w);
    if (sily.N) dodaj('N', b.id, miejsce, odczytaj(model.x, sily.N, x, strona), s.N[i]!, skale.N);
  });
  reakcje.forEach((r, i) => {
    const o = s.reakcje[i]!;
    dodaj('reakcje w pionie', b.id, `podpora ${r.idPodpory}`, r.R, o.R, skale.V);
    dodaj('moment podpory', b.id, `podpora ${r.idPodpory}`, r.M, o.M, skale.M);
    if (typeof r.wzdluz === 'number') dodaj('reakcje wzdłuż', b.id, `podpora ${r.idPodpory}`, r.wzdluz, o.wzdluz, skale.N);
  });
}

for (const b of dane.leza.filter((q) => !wybrana || q.id === wybrana)) {
  const projekt = zProjekt.parse(b.projekt);
  const w = przypadkiPodstawowe(zbudujModel(projekt));
  const blad = w.ok ? null : w.blad;
  dodaj('rozpoznany mechanizm', b.id, blad?.opis ?? 'silnik policzył belkę, która nie stoi', Number(blad?.rodzaj === 'mechanizm'), 1);
  if (blad?.rodzaj === 'mechanizm') dodaj('układ chwiejny', b.id, blad.opis, Number(blad.chwiejny), Number(b.chwiejny));
  dodaj('brakujące więzi', b.id, '', ukladStatyczny(projekt).wolneRuchy, b.brakuje);
  if (analizuj(projekt).ok) dodaj('rozpoznany mechanizm', b.id, 'analizuj', 0, 1);
}

let zle = false;
console.log(`\nPodpory i przeguby: ${dane.stoja.length} belek, które stoją (${dane.stoja.filter((b) => b.stopien === 0).length} statycznie wyznaczalnych), i ${dane.leza.length}, które nie stoją, krótkich ze ścinaniem ${zeScinaniem}, PyNite i numpy`);
for (const nazwa of Object.keys(TOLERANCJE) as Wielkosc[]) {
  const w = wpisy.filter((q) => q.wielkosc === nazwa).sort((p, q) => q.odchylka - p.odchylka);
  const poza = w.filter((q) => q.odchylka > TOLERANCJE[nazwa]);
  if (poza.length > 0 || (w.length === 0 && !wybrana)) zle = true;
  const jako = (v: number) => `${(v * 100).toFixed(4)}%`;
  console.log([nazwa.padEnd(26), String(w.length).padStart(5), (w[0] ? jako(w[0].odchylka) : 'BRAK').padStart(10), `do ${jako(TOLERANCJE[nazwa])}`.padStart(12), String(poza.length).padStart(4), w[0] ? `${w[0].belka} ${w[0].miejsce.slice(0, 60)}` : ''].join('  '));
  for (const q of poza.slice(0, 6)) console.log(`      poza: ${q.belka} ${q.miejsce}: silnik ${q.silnik.toPrecision(5)}, odniesienie ${q.odniesienie.toPrecision(5)}`);
}
console.log(zle ? '\nNIEZGODNE' : '\nZGODNE');
process.exit(zle ? 1 : 0);
