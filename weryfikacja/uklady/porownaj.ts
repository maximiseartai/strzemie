/**
 * Porównuje silnik układów z PyNite i OpenSees, a wykrywanie układów, które nie stoją, z rzędem macierzy więzi (`uklady.py`).
 *
 *   npx tsx weryfikacja/uklady/porownaj.ts
 *   npx tsx weryfikacja/uklady/porownaj.ts --uklad R3-07
 *
 * Kod wyjścia: 0 = wszystko w tolerancji, 1 = przekroczenie albo wielkość bez porównania.
 */
import { readFileSync } from 'node:fs';
import { wczytajUklad } from '../../pakiety/dokumenty/src/index.ts';
import { policzUklad, RUCHY, stanTeraz, wStacjach, type WykresPreta } from '../../pakiety/uklady/src/index.ts';

/** Ułamek największej wartości w układzie. Ustalone przed pierwszym porównaniem, takie same jak dla belek w `../porownaj.ts`. */
const TOLERANCJE = {
  'przesunięcia węzłów': 0.001, 'obroty węzłów': 0.001, 'reakcje, siły': 0.001, 'reakcje, momenty': 0.001, 'siły na końcach prętów': 0.001, 'momenty na końcach prętów': 0.001,
  'N, V w pręcie': 0.001, 'M, T w pręcie': 0.001, 'ugięcie w pręcie': 0.001,
  // Liczby całkowite i słowa muszą się zgadzać dokładnie.
  'stopień niewyznaczalności': 0, 'rozpoznany mechanizm': 0, 'brakujące więzi': 0,
} as const;
type Wielkosc = keyof typeof TOLERANCJE;

interface Uklad {
  id: string; stopien: number; jalowe: string[]; uklad: unknown; x: number[][];
  opensees: { ruch: number[][]; konce: number[][] };
  pynite?: { ruch: number[][]; reakcje: number[][]; wSrodku: Record<'N' | 'V' | 'Vbok' | 'M' | 'Mbok' | 'T' | 'w' | 'wbok', number[]>[] };
}
interface Dane { biblioteki: Record<string, string>; stoja: Uklad[]; dodatkowe: Uklad[]; leza: { id: string; brakuje: number; uklad: unknown }[] }

const dane = JSON.parse(readFileSync(new URL('./odniesienie.json', import.meta.url), 'utf8')) as Dane;
const wybrany = process.argv.includes('--uklad') ? process.argv[process.argv.indexOf('--uklad') + 1] : undefined;
const pasuje = (u: { id: string }) => !wybrany || u.id === wybrany;
const wpisy: { zrodlo: string; wielkosc: Wielkosc; uklad: string; miejsce: string; silnik: number; odniesienie: number; odchylka: number }[] = [];
const dodaj = (zrodlo: string, wielkosc: Wielkosc, uklad: string, miejsce: string, silnik: number, odniesienie: number, skala = 1) =>
  wpisy.push({ zrodlo, wielkosc, uklad, miejsce, silnik, odniesienie, odchylka: Number.isFinite(silnik) ? Math.abs(silnik - odniesienie) / skala : Infinity });
const najwieksza = (t: Iterable<number>) => { let m = 1e-9; for (const v of t) m = Math.max(m, Math.abs(v)); return m; };

for (const u of [...dane.stoja, ...dane.dodatkowe].filter(pasuje)) {
  const uklad = wczytajUklad(u.uklad);
  const wynik = policzUklad(uklad);
  dodaj('numpy', 'rozpoznany mechanizm', u.id, wynik.ok ? 'stoi' : wynik.uwagi[0]!.tresc, Number(!wynik.ok), 0);
  if (!wynik.ok) continue;
  dodaj('numpy', 'stopień niewyznaczalności', u.id, '', wynik.wyznaczalnosc.stopien, u.stopien);
  const stan = stanTeraz(wynik);
  const { konce } = u.opensees;
  // Siła rozstawiona na metr układu to moment, więc wartość bliska zeru nie jest dzielona przez drugą bliską zeru.
  const rozmiar = Math.max(...uklad.wezly.map((w) => Math.hypot(w.x, w.y, w.z)));
  const [F0, M0] = [[0, 1, 2, 6, 7, 8], [3, 4, 5, 9, 10, 11]].map((k) => najwieksza(konce.flatMap((q) => k.map((i) => q[i]!)))) as [number, number];
  const [F, M] = [Math.max(F0, M0 / rozmiar), Math.max(M0, 0.1 * F0)];
  for (const [zrodlo, ruch] of [['OpenSees', u.opensees.ruch], ['PyNite', u.pynite?.ruch ?? []]] as const) {
    const przesuniecie = najwieksza(ruch.flatMap((q) => q.slice(0, 3)));
    const obrot = Math.max(najwieksza(ruch.flatMap((q) => q.slice(3))), przesuniecie / rozmiar);
    ruch.forEach((q, w) => q.forEach((v, k) => {
      if (!wynik.model.ruchy[k] || (k > 2 && u.jalowe.includes(uklad.wezly[w]!.id))) return;
      dodaj(zrodlo, k < 3 ? 'przesunięcia węzłów' : 'obroty węzłów', u.id, `węzeł ${uklad.wezly[w]!.id}, ${RUCHY[k]}`, stan.ruch[6 * w + k]!, v, k < 3 ? przesuniecie : obrot);
    }));
  }
  konce.forEach((q, p) => q.forEach((v, k) => dodaj('OpenSees', k % 6 < 3 ? 'siły na końcach prętów' : 'momenty na końcach prętów', u.id, `pręt ${uklad.prety[p]!.id}, ${k}`, stan.konce[12 * p + k]!, v, k % 6 < 3 ? F : M)));
  if (!u.pynite) continue;
  uklad.wezly.forEach(({ id, podpora }, w) => RUCHY.forEach((r, k) => {
    if (!podpora || podpora.wiezy[r] === 'wolny' || !wynik.model.ruchy[k] || (k > 2 && u.jalowe.includes(id))) return;
    dodaj('PyNite', k < 3 ? 'reakcje, siły' : 'reakcje, momenty', u.id, `węzeł ${id}, ${r}`, stan.reakcje[6 * w + k]!, u.pynite!.reakcje[w]![k]!, k < 3 ? F : M);
  }));
  const wPretach = u.pynite.wSrodku;
  const ugiecie = najwieksza(wPretach.flatMap((q) => [...q.w, ...q.wbok]));
  u.x.forEach((x, p) => {
    const g = wynik.obciazenia.granice[p]!;
    const w: WykresPreta = wStacjach(wynik, stan, p, Float64Array.from(x), Int32Array.from(x, (t) => { let j = 0; while (j < g.length - 2 && t > g[j + 1]!) j++; return j; }));
    const o = wPretach[p]!;
    const kolumny = [
      ['N, V w pręcie', 'N', w.sily.N, o.N, F], ['N, V w pręcie', 'V', w.sily.V, o.V, F], ['N, V w pręcie', 'V w bok', w.sily.bok.V, o.Vbok, F],
      ['M, T w pręcie', 'M', w.sily.M, o.M, M], ['M, T w pręcie', 'M w bok', w.sily.bok.M, o.Mbok, M], ['M, T w pręcie', 'T', w.sily.T, o.T, M],
      ['ugięcie w pręcie', 'w dół', w.ugiecie.map((v) => v / 1000), o.w, ugiecie], ['ugięcie w pręcie', 'w bok', w.ugiecieBok.map((v) => v / 1000), o.wbok, ugiecie],
    ] as const;
    for (const [wielkosc, co, nasze, ich, skala] of kolumny) ich.forEach((v, i) => dodaj('PyNite', wielkosc, u.id, `pręt ${uklad.prety[p]!.id}, x = ${x[i]}, ${co}`, nasze[i]!, v, skala));
  });
}

for (const u of dane.leza.filter(pasuje)) {
  const wynik = policzUklad(wczytajUklad(u.uklad));
  const m = wynik.ok ? null : wynik.mechanizm;
  dodaj('numpy', 'rozpoznany mechanizm', u.id, m?.opis ?? 'silnik policzył układ, który nie stoi', Number(m !== null), 1);
  dodaj('numpy', 'brakujące więzi', u.id, '', m?.brakuje ?? 0, u.brakuje);
}

const wyznaczalne = dane.stoja.filter((u) => u.stopien === 0).length;
console.log(`\nUkłady prętów: ${dane.stoja.length} policzonych przez obie biblioteki (${wyznaczalne} statycznie wyznaczalnych), ${dane.dodatkowe.length} przez OpenSees i ${dane.leza.length}, które nie stoją`);
console.log(Object.entries(dane.biblioteki).map(([k, v]) => `${k} ${v}`).join(', '));
let zle = false;
for (const nazwa of Object.keys(TOLERANCJE) as Wielkosc[]) {
  const wszystkie = wpisy.filter((q) => q.wielkosc === nazwa);
  if (wszystkie.length === 0 && !wybrany) { zle = true; console.log(`${nazwa.padEnd(28)} BRAK PORÓWNANIA`); }
  for (const zrodlo of new Set(wszystkie.map((q) => q.zrodlo))) {
    const w = wszystkie.filter((q) => q.zrodlo === zrodlo).sort((p, q) => q.odchylka - p.odchylka);
    const poza = w.filter((q) => q.odchylka > TOLERANCJE[nazwa]);
    if (poza.length > 0) zle = true;
    const jako = (v: number) => `${(v * 100).toFixed(5)}%`;
    console.log([nazwa.padEnd(28), zrodlo.padEnd(9), String(w.length).padStart(6), jako(w[0]!.odchylka).padStart(12), `do ${jako(TOLERANCJE[nazwa])}`.padStart(13), String(poza.length).padStart(5), `${w[0]!.uklad} ${w[0]!.miejsce.slice(0, 60)}`].join('  '));
    for (const q of poza.slice(0, 5)) console.log(`      poza: ${q.uklad} ${q.miejsce}: silnik ${q.silnik.toPrecision(6)}, odniesienie ${q.odniesienie.toPrecision(6)}`);
  }
}
console.log(zle ? '\nNIEZGODNE' : '\nZGODNE');
process.exit(zle ? 1 : 0);
