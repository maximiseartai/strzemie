/**
 * Porównuje stopę z niezależnym rachunkiem w Pythonie (`stopa.py`): odpór gruntu z odrywaniem, nośność gruntu, momenty, ścinanie i przebicie.
 *
 *   npx tsx weryfikacja/porownaj-stopa.ts
 *
 * Kod wyjścia: 0 = wszystko w tolerancji, 1 = przekroczenie albo wielkość bez porównania.
 */
import { readFileSync } from 'node:fs';
import { betonKlasy, PARAMETRY_PL, stalGatunku, type KlasaBetonu } from '@strzemie/silnik';
import {
  OPCJE_STOPY, policzStope, przebicieNaObwodzie, WSPOLCZYNNIKI_GRUNTU_PL, zGrunt, zStopa, type DaneStopy, type Grunt, type KierunekStopy, type OpcjeStopy, type SilyStopy, type Stopa,
} from '../pakiety/silnik/src/stopa/index.ts';
import { nosnoscGruntu } from '../pakiety/silnik/src/stopa/grunt.ts';
import { przebicieStopy } from '../pakiety/silnik/src/stopa/przebicie.ts';
import { podparcia } from '../pakiety/silnik/src/stopa/przekroje.ts';
import { osiadanieStopy } from '../pakiety/silnik/src/stopa/osiadanie.ts';
import { podlozeStopy } from '../pakiety/silnik/src/stopa/podloze.ts';
import { nosnoscWarstwy } from '../pakiety/silnik/src/stopa/slabsza.ts';
import { scinanieStopy, zginanieStopy } from '../pakiety/silnik/src/stopa/zginanie.ts';

/** Ułamek wartości albo podanej skali. Ustalone przed pierwszym porównaniem. Siatka w Pythonie ma 500 × 500 pól i stąd większość odchyłki momentów i ścinania. */
const TOLERANCJE = {
  'siła i mimośród': 1e-6, 'naprężenia w narożach': 1e-3, 'dociskana część': 5e-3, 'R_k z odpływem': 1e-6, 'R_k bez odpływu': 1e-6, 'ile warstw głębiej': 0, 'R_k głębszych warstw': 1e-6, 'R_k głębszych bez odpływu': 1e-6, 'osiadanie': 1e-6, 'zasięg osiadania': 1e-6, 'moment wspornika': 2e-3, 'moment na trapezie': 1e-2,
  'ścinanie': 3e-3, 'długość obwodu': 1e-3, 'wskaźnik obwodu': 2e-3, 'siła przebijająca': 3e-3, 'naprężenie na obwodzie': 3e-3, 'nośność na przebicie': 1e-6, 'najgorszy obwód': 3e-3,
} as const;
type Wielkosc = keyof typeof TOLERANCJE;

interface Obwod { a?: number; u: number; W?: [number, number]; VRed?: number; vEd?: number; cale?: boolean }
interface Przypadek {
  id: string;
  stopa: Stopa;
  grunt: Grunt;
  fck: number;
  stale: SilyStopy;
  zmienne: SilyStopy;
  odprezenie?: OpcjeStopy['odprezenie'];
  wynik: {
    V: number; e: [number, number]; naroza: number[]; udzial: number; RkZ: number; RkBez: number; glebiej: { nr: number; RkZ: number; RkBez: number }[]; osiadanie?: { s: number; zasieg: number }; momenty: Record<KierunekStopy, number>; trapezy: Record<KierunekStopy, number>; scinanie: number | null;
    obwody: Obwod[]; przebicie: number; vRdc: number;
  };
}
const KLASY: Record<number, KlasaBetonu> = { 20: 'C20/25', 25: 'C25/30', 30: 'C30/37', 40: 'C40/50' };

const wpisy: { wielkosc: Wielkosc; id: string; odchylka: number }[] = [];
const licznik = { oderwane: 0, uciete: 0 };

function porownaj(q: Przypadek): void {
  const dodaj = (wielkosc: Wielkosc, silnik: number, odniesienie: number, skala = Math.abs(odniesienie)) =>
    wpisy.push({ wielkosc, id: q.id, odchylka: Number.isFinite(silnik) ? Math.abs(silnik - odniesienie) / Math.max(skala, 1e-12) : Infinity });
  const dane: DaneStopy = {
    stopa: zStopa.parse(q.stopa), grunt: zGrunt.parse(q.grunt), beton: betonKlasy(KLASY[q.fck]!), stal: stalGatunku('B500SP'), ciezar: 25, kruszywo: 16, parametry: PARAMETRY_PL, wspolczynniki: WSPOLCZYNNIKI_GRUNTU_PL,
    zestawy: [{ id: 'z', nazwa: 'z', sytuacja: 'trwala', sily: { rodzaj: 'charakterystyczne', stale: q.stale, zmienne: q.zmienne } }], opcje: { ...OPCJE_STOPY, ...(q.odprezenie === undefined ? null : { odprezenie: q.odprezenie }) },
  };
  const { wynik: w } = q;
  const { ciezar, kombinacje, grunt } = policzStope(dane);

  const k = kombinacje.find((x) => x.nazwa === '1,35·G + 1,5·Q') ?? kombinacje[0]!;
  const { L, B } = dane.stopa.stopnie[0]!;
  const { V, e, odpor } = k.obliczeniowe.efektywne;
  dodaj('siła i mimośród', V, w.V);
  dodaj('siła i mimośród', e.L, w.e[0], L);
  dodaj('siła i mimośród', e.B, w.e[1], B);
  const max = Math.max(...w.naroza);
  w.naroza.forEach((s, i) => dodaj('naprężenia w narożach', odpor!.naroza[i]!.sigma, s, max));
  dodaj('dociskana część', odpor!.udzial, w.udzial, 1);
  if (odpor!.udzial < 1) licznik.oderwane++;
  const podloze = podlozeStopy(dane)!;

  dodaj('R_k z odpływem', nosnoscGruntu(dane, podloze, k, 'zOdplywem').Rk, w.RkZ, Math.max(w.RkZ, 1));
  dodaj('R_k bez odpływu', nosnoscGruntu(dane, podloze, k, 'bezOdplywu').Rk, w.RkBez, Math.max(w.RkBez, 1));
  dodaj('ile warstw głębiej', grunt.warstwy.length, w.glebiej.length, 1);

  if (w.osiadanie) {
    const przebieg = osiadanieStopy(dane, { podloze, przyjete: [] }, [k]);
    const policzone = 'bezModulu' in przebieg ? { s: Infinity, zasieg: Infinity } : przebieg;

    dodaj('osiadanie', policzone.s, w.osiadanie.s);
    dodaj('zasięg osiadania', policzone.zasieg, w.osiadanie.zasieg);
  }

  for (const { nr, RkZ, RkBez } of w.glebiej) {
    dodaj('R_k głębszych warstw', nosnoscWarstwy(dane, podloze, nr, k, 'zOdplywem').Rk, RkZ, Math.max(RkZ, 1));
    dodaj('R_k głębszych bez odpływu', nosnoscWarstwy(dane, podloze, nr, k, 'bezOdplywu').Rk, RkBez, Math.max(RkBez, 1));
  }

  for (const kier of ['L', 'B'] as const) {
    const z = zginanieStopy(dane, ciezar, k, kier);
    // Mały moment to różnica dużych liczb, więc skalą jest siła razy bok.
    const skala = Math.max(Math.abs(w.momenty[kier]), 0.02 * k.obliczeniowe.slup.V * dane.stopa.stopnie[0]![kier]);
    dodaj('moment wspornika', z!.inaczej.wGlebi, Math.max(0, w.momenty[kier]), skala);
    dodaj('moment na trapezie', z!.inaczej.trapezowe, Math.max(0, w.trapezy[kier]), skala);
  }
  if (w.scinanie !== null) {
    const s = Math.max(...(['L', 'B'] as const).map((kier) => scinanieStopy(dane, ciezar, k, kier)?.wytezenie ?? 0));
    dodaj('ścinanie', s, w.scinanie, Math.max(w.scinanie, 0.05));
  }
  const p = przebicieStopy(dane, ciezar, k, podparcia(dane.stopa)[0]!)!;
  dodaj('nośność na przebicie', p.vRdc, w.vRdc);
  dodaj('najgorszy obwód', p.krytyczny?.wytezenie ?? 0, w.przebicie, Math.max(w.przebicie, 0.05));
  for (const o of w.obwody) {
    if (o.a === undefined || o.u < 0.05) continue;
    const s = przebicieNaObwodzie(dane, ciezar, k, o.a)!;
    if (!o.cale) licznik.uciete++;
    dodaj('długość obwodu', s.u, o.u);
    dodaj('wskaźnik obwodu', s.W.L, o.W![0]);
    dodaj('wskaźnik obwodu', s.W.B, o.W![1]);
    dodaj('siła przebijająca', s.VEdRed, o.VRed!, k.obliczeniowe.slup.V);
    dodaj('naprężenie na obwodzie', s.vEd, o.vEd!, Math.max(o.vEd!, 0.1 * p.vRdc));
  }
}

const przypadki = JSON.parse(readFileSync(new URL('./odniesienie/stopa.json', import.meta.url), 'utf8')) as Przypadek[];
przypadki.forEach(porownaj);
let zle = 0;
for (const [wielkosc, tolerancja] of Object.entries(TOLERANCJE) as [Wielkosc, number][]) {
  const te = wpisy.filter((w) => w.wielkosc === wielkosc);
  const najgorszy = te.reduce((a, b) => (b.odchylka > a.odchylka ? b : a), { id: 'brak', odchylka: te.length === 0 ? Infinity : 0 });
  const ok = najgorszy.odchylka <= tolerancja;
  if (!ok) zle++;
  console.log(`${ok ? 'zgodne ' : 'BŁĄD   '} ${wielkosc.padEnd(24)} ${String(te.length).padStart(4)} porównań, największa odchyłka ${najgorszy.odchylka.toExponential(1)} (${najgorszy.id}), wolno ${tolerancja}`);
}
console.log(`${przypadki.length} stóp, ${licznik.oderwane} odrywa się od gruntu, ${licznik.uciete} obwodów wychodzi poza stopę.`);
process.exit(zle > 0 ? 1 : 0);
