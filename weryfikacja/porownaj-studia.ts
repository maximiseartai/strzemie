/**
 * Porównuje linie wpływu, wzory w przedziałach, reakcje krok po kroku i wymiarowanie na zginanie z niezależnym rachunkiem (`studia.py`).
 *
 *   npx tsx weryfikacja/porownaj-studia.ts
 *   npx tsx weryfikacja/porownaj-studia.ts --belka W013
 *
 * Kod wyjścia: 0 = wszystko w tolerancji, 1 = przekroczenie albo wielkość bez porównania.
 */
import { readFileSync } from 'node:fs';
import {
  analizuj, liniaWplywu, obciazeniaPolozone, rzedna, silyWPrzedzialach, trzyma, ukladKrokami, wymiarujZginanie, wynikZLinii, zProjekt,
  type WielkoscWplywu, uginaSieOdScinania } from '@strzemie/silnik';

/** Ułamek największej wartości tej wielkości w belce. Pręty muszą się zgadzać co do sztuki. */
const TOLERANCJE = {
  'linia wpływu R': 1e-4, 'linia wpływu momentu podpory': 1e-4, 'linia wpływu M': 1e-4, 'linia wpływu V': 1e-4, 'linia razy obciążenie': 1e-4,
  'V(x) ze wzoru': 1e-4, 'M(x) ze wzoru': 1e-4, 'reakcje krok po kroku': 1e-4, 'stopień niewyznaczalności': 0,
  'ξ_eff': 1e-4, 'ζ_eff': 1e-4, 'A_s1': 1e-4, 'A_s2': 1e-4, 'liczba prętów': 0,
} as const;
type Wielkosc = keyof typeof TOLERANCJE;

type SilyXZ = Record<'M' | 'V', number>;
type ReakcjaXZ = Record<'R' | 'Mu', number>;
interface Wyniki {
  wPrzekroju: SilyXZ;
  reakcje: ReakcjaXZ[];
  wplyw: (SilyXZ & { x: number; reakcje: ReakcjaXZ[] })[];
  punkty: (SilyXZ & { x: number })[];
}

interface Dane {
  belki: ({ id: string; stopien: number; projekt: unknown; przekroj: number; zeScinaniem: Wyniki | null } & Wyniki)[];
  przekroje: { id: string; projekt: unknown; M: number; d: number; n: number; xi: number; zeta: number; As1: number; As2: number }[];
}

const dane = JSON.parse(readFileSync(new URL('./odniesienie/studia.json', import.meta.url), 'utf8')) as Dane;
const wybrana = process.argv.includes('--belka') ? process.argv[process.argv.indexOf('--belka') + 1] : undefined;
const wpisy: { wielkosc: Wielkosc; belka: string; miejsce: string; silnik: number; odniesienie: number; odchylka: number }[] = [];
const dodaj = (wielkosc: Wielkosc, belka: string, miejsce: string, silnik: number, odniesienie: number, skala = 1) =>
  wpisy.push({ wielkosc, belka, miejsce, silnik, odniesienie, odchylka: Number.isFinite(silnik) ? Math.abs(silnik - odniesienie) / skala : Infinity });
const najwieksza = (t: readonly number[], najmniej: number) => t.reduce((m, v) => Math.max(m, Math.abs(v)), najmniej);
const policz = (projekt: unknown) => {
  const w = analizuj(zProjekt.parse(projekt));
  if (!w.ok) throw new Error(w.uwagi[0]!.tresc);
  return w;
};

let zeScinaniem = 0;

for (const zapisana of dane.belki.filter((q) => !wybrana || q.id === wybrana)) {
  const { model, analiza } = policz(zapisana.projekt);
  const krotka = uginaSieOdScinania(model);

  if (krotka && !zapisana.zeScinaniem) throw new Error(`${zapisana.id}: belka krótka jak tarcza, a studia.py nie policzyło jej ze ścinaniem.`);

  if (krotka) zeScinaniem++;
  const b = { ...zapisana, ...(krotka && zapisana.zeScinaniem) };
  const { podpory, dlugosc: L } = model.projekt.belka;
  const obciazenia = obciazeniaPolozone(model);
  const linia = (wielkosc: Wielkosc, w: WielkoscWplywu, zPrzypadku: (q: Dane['belki'][number]['wplyw'][number]) => number, odObciazen: number, najmniej: number) => {
    const l = liniaWplywu(model, w)!;
    const skala = najwieksza(b.wplyw.map(zPrzypadku), najmniej);
    for (const q of b.wplyw) dodaj(wielkosc, b.id, `siła w ${q.x}`, rzedna(l, q.x).prawa, zPrzypadku(q), skala);
    dodaj('linia razy obciążenie', b.id, JSON.stringify(w), wynikZLinii(l, obciazenia), odObciazen, najwieksza([odObciazen], 10 * skala));
  };
  podpory.forEach((p, i) => {
    if (trzyma(p.wiezy.pion)) linia('linia wpływu R', { rodzaj: 'R', idPodpory: p.id }, (q) => q.reakcje[i]!.R, b.reakcje[i]!.R, 0.1);
    if (trzyma(p.wiezy.obrot)) linia('linia wpływu momentu podpory', { rodzaj: 'Mu', idPodpory: p.id }, (q) => q.reakcje[i]!.Mu, b.reakcje[i]!.Mu, 0.1 * L);
  });
  linia('linia wpływu M', { rodzaj: 'M', x: b.przekroj }, (q) => q.M, b.wPrzekroju.M, 0.1 * L);
  linia('linia wpływu V', { rodzaj: 'V', x: b.przekroj }, (q) => q.V, b.wPrzekroju.V, 0.1);

  const przedzialy = silyWPrzedzialach(model, analiza.reakcje.teraz);
  for (const s of ['V', 'M'] as const) {
    const skala = najwieksza(b.punkty.map((q) => q[s]), 1);
    for (const q of b.punkty) {
      const p = przedzialy.find((o) => q.x >= o.od && q.x < o.do)!;
      dodaj(`${s}(x) ze wzoru`, b.id, `x=${q.x}`, p[s].reduceRight((suma, a) => suma * (q.x - p.od) + a, 0), q[s], skala);
    }
  }
  const u = ukladKrokami(model, analiza.reakcje.teraz);
  dodaj('stopień niewyznaczalności', b.id, '', u.stopien, b.stopien);
  const skala = najwieksza(b.reakcje.flatMap((r) => [r.R, r.Mu]), 1);
  podpory.forEach((p, i) => {
    for (const [symbol, ma] of [[`R_{${p.id}}`, b.reakcje[i]!.R], [`M_{${p.id}}`, b.reakcje[i]!.Mu]] as const) {
      const krok = u.kroki.find((k) => k.symbol === symbol);
      if (krok) dodaj('reakcje krok po kroku', b.id, symbol, krok.wynik, ma, skala);
    }
  });
}

for (const p of dane.przekroje.filter((q) => !wybrana || q.id === wybrana)) {
  const { model, analiza } = policz(p.projekt);
  const w = wymiarujZginanie(model, analiza, 'dol')!;
  dodaj('ξ_eff', p.id, '', w.As2 > 0 ? w.xiEffLim : w.xiEff!, p.xi);
  // W teowniku ζ z zajęć dotyczy samego środnika, a tutaj ramię liczy się dla całego ściskanego betonu, więc porównujemy prostokąty.
  if (p.As2 === 0 && !w.kroki.some((k) => k.symbol === 'M_1')) dodaj('ζ_eff', p.id, '', w.zetaEff, p.zeta);
  dodaj('A_s1', p.id, '', w.As1, p.As1, p.As1);
  if (p.As2 > 0 || w.As2 > 0) dodaj('A_s2', p.id, '', w.As2, p.As2, Math.max(p.As2, 1));
  dodaj('liczba prętów', p.id, '', w.prety?.liczba ?? 0, p.n);
}

let zle = false;
console.log(`\nNa studiach: ${dane.belki.length} belek (${dane.belki.filter((b) => b.stopien === 0).length} statycznie wyznaczalnych, ${zeScinaniem} krótkich ze ścinaniem) po ${dane.belki[0]!.wplyw.length} położeń siły 1 kN, PyNite, i ${dane.przekroje.length} przekrojów z równowagi`);
for (const nazwa of Object.keys(TOLERANCJE) as Wielkosc[]) {
  const w = wpisy.filter((q) => q.wielkosc === nazwa).sort((p, q) => q.odchylka - p.odchylka);
  const poza = w.filter((q) => q.odchylka > TOLERANCJE[nazwa]);
  if (poza.length > 0 || (w.length === 0 && !wybrana)) zle = true;
  const jako = (v: number) => `${(v * 100).toFixed(5)}%`;
  console.log([nazwa.padEnd(30), String(w.length).padStart(5), (w[0] ? jako(w[0].odchylka) : 'BRAK').padStart(11), `do ${jako(TOLERANCJE[nazwa])}`.padStart(13), String(poza.length).padStart(4), w[0] ? `${w[0].belka} ${w[0].miejsce.slice(0, 60)}` : ''].join('  '));
  for (const q of poza.slice(0, 6)) console.log(`      poza: ${q.belka} ${q.miejsce}: silnik ${q.silnik.toPrecision(6)}, odniesienie ${q.odniesienie.toPrecision(6)}`);
}
console.log(zle ? '\nNIEZGODNE' : '\nZGODNE');
process.exit(zle ? 1 : 0);
