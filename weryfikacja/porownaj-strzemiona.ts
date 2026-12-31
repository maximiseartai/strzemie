/**
 * Porównuje projektowanie strzemion z niezależnym rachunkiem (`strzemiona.py`).
 *
 *   npx tsx weryfikacja/porownaj-strzemiona.ts
 *   npx tsx weryfikacja/porownaj-strzemiona.ts --belka S013
 *
 * Kod wyjścia: 0 = wszystko w tolerancji, 1 = przekroczenie albo wielkość bez porównania.
 */
import { readFileSync } from 'node:fs';
import { analizuj, zaprojektujStrzemiona, zProjekt, type StanStrzemion } from '@strzemie/silnik';

/** Ułamek wartości. Rodzaj strzemion i przyjęty rozstaw muszą się zgadzać co do sztuki. */
const TOLERANCJE = {
  'V_Ed w osi': 1e-4, 'V_Ed w odległości d': 1e-4, 'V_Ed w licu': 1e-4, 'V_Rd,c': 1e-4, 'rodzaj strzemion': 0, 'cot θ': 1e-4, 'V_Rd,max': 1e-4, 'potrzebny rozstaw': 1e-4, 'odcinek l_w': 1e-4,
  'przyjęty rozstaw': 0, 'A_sw,max': 1e-4, 'rozstaw poza odcinkiem': 0,
} as const;

type Wielkosc = keyof typeof TOLERANCJE;

interface Miejsce {
  x: number; znak: 1 | -1; VEd: number; VEdD: number; VEdLico?: number; VRdc: number; stan: StanStrzemion; cot?: number; VRdmax?: number; s?: number; lw?: number; przyjety?: number; AswMax?: number;
}

const dane = JSON.parse(readFileSync(new URL('./odniesienie/strzemiona.json', import.meta.url), 'utf8')) as { belki: { id: string; projekt: unknown; konstrukcyjny: number; miejsca: Miejsce[] }[] };

const wybrana = process.argv.includes('--belka') ? process.argv[process.argv.indexOf('--belka') + 1] : undefined;

const wpisy: { wielkosc: Wielkosc; gdzie: string; silnik: number; odniesienie: number; odchylka: number }[] = [];

const dodaj = (wielkosc: Wielkosc, gdzie: string, silnik: number | null | undefined, odniesienie: number) =>
  wpisy.push({ wielkosc, gdzie, silnik: silnik ?? NaN, odniesienie, odchylka: silnik == null || !Number.isFinite(silnik) ? Infinity : Math.abs(silnik - odniesienie) / Math.max(Math.abs(odniesienie), 1e-3) });

for (const b of dane.belki.filter((q) => !wybrana || q.id === wybrana)) {
  const w = analizuj(zProjekt.parse(b.projekt));

  if (!w.ok) throw new Error(w.uwagi[0]!.tresc);
  const p = zaprojektujStrzemiona(w);
  dodaj('rozstaw poza odcinkiem', b.id, p?.konstrukcyjny, b.konstrukcyjny);

  for (const m of b.miejsca) {
    const gdzie = `${b.id} x=${m.x} ${m.znak > 0 ? 'w prawo' : 'w lewo'}`;
    const q = p?.miejsca.find((c) => Math.abs(c.miejsce.x - m.x) < 1e-6 && c.miejsce.znak === m.znak);
    // Zbyt gęste strzemiona Python tylko liczy, a silnik ich nie przyjmuje.
    const stan = q?.stan === 'zaGesto' && m.stan === 'obliczeniowe' ? 'obliczeniowe' : q?.stan;
    dodaj('rodzaj strzemion', gdzie, stan === m.stan ? 1 : 0, 1);
    dodaj('V_Ed w osi', gdzie, q?.VEd, m.VEd);
    dodaj('V_Ed w odległości d', gdzie, q?.VEdD, m.VEdD);

    if (m.VEdLico !== undefined) dodaj('V_Ed w licu', gdzie, q?.VEdLico, m.VEdLico);
    dodaj('V_Rd,c', gdzie, q?.VRdc, m.VRdc);

    if (m.cot !== undefined) dodaj('cot θ', gdzie, q?.cotTheta, m.cot);

    if (m.VRdmax !== undefined) dodaj('V_Rd,max', gdzie, q?.VRdmax, m.VRdmax);

    if (m.s !== undefined) dodaj('potrzebny rozstaw', gdzie, q?.sPotrzebny, m.s);

    if (m.lw !== undefined) dodaj('odcinek l_w', gdzie, q?.lw, m.lw);

    if (q?.rozstaw != null && m.przyjety !== undefined) {
      dodaj('przyjęty rozstaw', gdzie, q.rozstaw, m.przyjety);
      dodaj('A_sw,max', gdzie, q.kroki.find((k) => k.symbol === 'A_{sw,max}')?.wynik, m.AswMax!);
    }
  }
}

let zle = false;

const miejsca = dane.belki.flatMap((b) => b.miejsca);

console.log(`\nStrzemiona: ${dane.belki.length} belek, ${miejsca.length} miejsc przy podporach, w tym ${miejsca.filter((m) => m.stan === 'obliczeniowe').length} ze strzemionami z obliczeń i ${miejsca.filter((m) => m.stan === 'zmiazdzenie').length} za słabych na zmiażdżenie`);

for (const nazwa of Object.keys(TOLERANCJE) as Wielkosc[]) {
  const w = wpisy.filter((q) => q.wielkosc === nazwa).sort((p, q) => q.odchylka - p.odchylka);
  const poza = w.filter((q) => q.odchylka > TOLERANCJE[nazwa]);

  if (poza.length > 0 || (w.length === 0 && !wybrana)) zle = true;
  const jako = (v: number) => `${(v * 100).toFixed(5)}%`;
  console.log([nazwa.padEnd(24), String(w.length).padStart(5), (w[0] ? jako(w[0].odchylka) : 'BRAK').padStart(11), `do ${jako(TOLERANCJE[nazwa])}`.padStart(13), String(poza.length).padStart(4), w[0]?.gdzie ?? ''].join('  '));

  for (const q of poza.slice(0, 6)) console.log(`      poza: ${q.gdzie}: silnik ${q.silnik.toPrecision(6)}, odniesienie ${q.odniesienie.toPrecision(6)}`);
}

console.log(zle ? '\nNIEZGODNE' : '\nZGODNE');

process.exit(zle ? 1 : 0);
