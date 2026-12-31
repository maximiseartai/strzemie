/**
 * Porównuje wymiary wstępne oraz uproszczone rysy i ugięcie z niezależnym rachunkiem (`zajecia.py`).
 *
 *   npx tsx weryfikacja/porownaj-zajecia.ts
 *   npx tsx weryfikacja/porownaj-zajecia.ts --belka J013
 *
 * Kod wyjścia: 0 = wszystko w tolerancji, 1 = przekroczenie albo wielkość bez porównania.
 */
import { readFileSync } from 'node:fs';
import { analizuj, dwieDrogi, wymiaryWstepne, zProjekt, type Krok } from '@strzemie/silnik';

/** Ułamek wartości. To, czy tablica wystarcza, i wysokość w centymetrach muszą się zgadzać dokładnie. */
const TOLERANCJE = {
  'σ_s w rysie': 1e-4, 'czy tablica sięga': 0, 'średnica z tablicy': 1e-4, 'największa średnica': 1e-4, 'l/d': 1e-4, '(l/d)₀': 1e-4, 'δ₁ · δ₂ · δ₃': 1e-4, '(l/d)_lim': 1e-4,
  'wymiary wstępne, d': 1e-4, 'wymiary wstępne, h': 0,
} as const;
type Wielkosc = keyof typeof TOLERANCJE;
interface Belka {
  id: string; projekt: unknown; pekaQP: boolean; sigmaQP?: number; zTablicy?: number | null; fiMax?: number | null; ld: number; podstawowa: number; delty: number[]; ldLim: number;
  wstepne?: { MEd: number; ro: number; b: number; d: number; h: number };
}
const dane = JSON.parse(readFileSync(new URL('./odniesienie/zajecia.json', import.meta.url), 'utf8')) as { belki: Belka[] };
const wybrana = process.argv.includes('--belka') ? process.argv[process.argv.indexOf('--belka') + 1] : undefined;
const wpisy: { wielkosc: Wielkosc; belka: string; silnik: number; odniesienie: number; odchylka: number }[] = [];
const dodaj = (wielkosc: Wielkosc, belka: string, silnik: number | undefined, odniesienie: number) =>
  wpisy.push({ wielkosc, belka, silnik: silnik ?? NaN, odniesienie, odchylka: silnik !== undefined && Number.isFinite(silnik) ? Math.abs(silnik - odniesienie) / Math.max(Math.abs(odniesienie), 1e-9) : Infinity });
const krok = (kroki: readonly Krok[] | undefined, symbol: string) => kroki?.find((k) => k.symbol === symbol)?.wynik;

for (const b of dane.belki.filter((q) => !wybrana || q.id === wybrana)) {
  const w = analizuj(zProjekt.parse(b.projekt));
  if (!w.ok) throw new Error(w.uwagi[0]!.tresc);
  const [rysa, ugiecie] = [dwieDrogi(w).find((d) => d.rodzaj === 'rysa'), dwieDrogi(w).find((d) => d.rodzaj === 'ugiecie')];
  if (b.pekaQP) {
    dodaj('czy tablica sięga', b.id, rysa?.uproszczona ? 1 : 0, b.zTablicy === null ? 0 : 1);
    if (b.zTablicy != null) {
      dodaj('σ_s w rysie', b.id, krok(rysa?.uproszczona?.kroki, String.raw`\sigma_s`), b.sigmaQP!);
      dodaj('średnica z tablicy', b.id, krok(rysa?.uproszczona?.kroki, String.raw`\phi_s^*`), b.zTablicy);
      dodaj('największa średnica', b.id, rysa?.uproszczona?.granica, b.fiMax!);
    }
  }
  const kroki = ugiecie?.uproszczona?.kroki;
  dodaj('l/d', b.id, ugiecie?.uproszczona?.wartosc, b.ld);
  dodaj('(l/d)₀', b.id, krok(kroki, '(l/d)_0'), b.podstawowa);
  b.delty.forEach((delta, i) => dodaj('δ₁ · δ₂ · δ₃', b.id, krok(kroki, String.raw`\delta_${i + 1}`), delta));
  dodaj('(l/d)_lim', b.id, ugiecie?.uproszczona?.granica, b.ldLim);
  if (b.wstepne) {
    const { MEd, ro, b: szer, d, h } = b.wstepne;
    const q = wymiaryWstepne(w.model, MEd, szer, ro);
    dodaj('wymiary wstępne, d', b.id, q.d, d);
    dodaj('wymiary wstępne, h', b.id, q.h, h);
  }
}

let zle = false;
console.log(`\nJak na zajęciach: ${dane.belki.length} belek, ${dane.belki.filter((b) => b.pekaQP).length} z rysami i ${dane.belki.filter((b) => b.wstepne).length} wymiarów wstępnych`);
for (const nazwa of Object.keys(TOLERANCJE) as Wielkosc[]) {
  const w = wpisy.filter((q) => q.wielkosc === nazwa).sort((p, q) => q.odchylka - p.odchylka);
  const poza = w.filter((q) => q.odchylka > TOLERANCJE[nazwa]);
  if (poza.length > 0 || (w.length === 0 && !wybrana)) zle = true;
  const jako = (v: number) => `${(v * 100).toFixed(5)}%`;
  console.log([nazwa.padEnd(22), String(w.length).padStart(5), (w[0] ? jako(w[0].odchylka) : 'BRAK').padStart(11), `do ${jako(TOLERANCJE[nazwa])}`.padStart(13), String(poza.length).padStart(4), w[0]?.belka ?? ''].join('  '));
  for (const q of poza.slice(0, 6)) console.log(`      poza: ${q.belka}: silnik ${q.silnik.toPrecision(6)}, odniesienie ${q.odniesienie.toPrecision(6)}`);
}
console.log(zle ? '\nNIEZGODNE' : '\nZGODNE');
process.exit(zle ? 1 : 0);
