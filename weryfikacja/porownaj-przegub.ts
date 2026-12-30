/**
 * Porównuje zakotwienie prętów przy przegubie i ruch części na przegubach z rachunkiem w Pythonie (`przegub.py`).
 *
 *   npx tsx weryfikacja/porownaj-przegub.ts
 *
 * Kod wyjścia: 0 = wszystko w tolerancji, 1 = przekroczenie albo wielkość bez porównania.
 */
import { readFileSync } from 'node:fs';
import { analizuj, nowyProjekt, RODZAJE_PODPOR, RODZAJE_PRZEGUBOW, type KlasaBetonu, type Projekt } from '@strzemie/silnik';
import { koncePrzyPrzegubach } from '../pakiety/silnik/src/sgn/zakotwienie-przegubu.ts';
import type { UkladRuchu } from '../pakiety/silnik/src/zniszczenie/budowa.ts';
import type { Cialo } from '../pakiety/silnik/src/zniszczenie/czesci.ts';
import { calkuj } from '../pakiety/silnik/src/zniszczenie/ruch.ts';

/** Ustalone przed pierwszym porównaniem. Siły i długości są ze wzorów, a miejsce najbliższe wyrwania silnik szuka co kilka centymetrów. */
const TOLERANCJE = { 'siła przy przegubie': 0.0001, 'l_bd i długość, która jest': 0.0001, 'wykorzystanie najgorszego miejsca': 0.01, 'kąty wahadeł': 0.002 } as const;
type Wielkosc = keyof typeof TOLERANCJE;

interface Koniec { strona: 'gora' | 'dol'; wytezenie: number | null; lbd: number; jest: number; sigma: number; przyPrzegubie: number }
interface Belka {
  id: string; a: number; l: number; b: number; h: number; fck: number; c: number; fiw: number; cot: number; q: number; P: number; xp: number; V: number;
  gora: { fi: number; ile: number }; dol: { fi: number; ile: number }; konce: Koniec[];
}
interface Wahadlo { id: string; l1: number; m1: number; m2: number; s1: number; s2: number; J1: number; J2: number; t: number[]; kat1: number[]; kat2: number[] }
const dane = JSON.parse(readFileSync(new URL('./odniesienie/przegub.json', import.meta.url), 'utf8')) as { zakotwienie: Belka[]; wahadla: Wahadlo[] };

const wpisy: { wielkosc: Wielkosc; gdzie: string; silnik: number; odniesienie: number; odchylka: number }[] = [];
const dodaj = (wielkosc: Wielkosc, gdzie: string, silnik: number, odniesienie: number, skala = Math.abs(odniesienie)) =>
  wpisy.push({ wielkosc, gdzie, silnik, odniesienie, odchylka: Number.isFinite(silnik) ? Math.abs(silnik - odniesienie) / Math.max(skala, 1e-9) : Infinity });

function projekt(b: Belka): Projekt {
  const p = nowyProjekt();
  const L = b.a + b.l;
  const [A, B] = p.belka.podpory as [Projekt['belka']['podpory'][0], Projekt['belka']['podpory'][0]];
  p.belka = {
    dlugosc: L, podpory: [{ ...A, x: 0, wiezy: RODZAJE_PODPOR.utwierdzenie.wiezy, zakotwienie: 1200 }, { ...B, x: L, wiezy: RODZAJE_PODPOR.przegubowaPrzesuwna.wiezy }],
    przeguby: [{ id: 'p', x: b.a, zwalnia: RODZAJE_PRZEGUBOW.przegub.zwalnia }],
  };
  p.przekroj = { ksztalt: 'prostokat', b: b.b, h: b.h };
  p.materialy = { ...p.materialy, beton: ({ 25: 'C25/30', 30: 'C30/37', 40: 'C40/50' } as Record<number, KlasaBetonu>)[b.fck]!, stalPodluzna: 'B500B', stalStrzemion: 'B500B' };
  p.zbrojenie = {
    ...p.zbrojenie, otulina: b.c, prety: (['gora', 'dol'] as const).map((polozenie) => ({ id: polozenie, polozenie, warstwa: 1, liczba: b[polozenie].ile, srednica: b[polozenie].fi, odX: 0, doX: L })),
    strzemiona: [{ id: 's', odX: 0, doX: L, srednica: b.fiw, ramiona: 2, rozstaw: 100 }],
  };
  p.ciezarWlasny = false;
  const wspolne = { nazwa: '', dzialanie: 'G', mimosrod: 0 } as const;
  p.obciazenia = [{ ...wspolne, id: 'q', rodzaj: 'liniowe', x1: 0, x2: L, q1: b.q, q2: b.q }, { ...wspolne, id: 'P', rodzaj: 'sila', x: b.xp, P: b.P }];
  p.parametry = { ...p.parametry, kombinacja: '6.10', gammaGsup: 1.35, gammaC: 1.4, gammaS: 1.15, alfaCT: 1, cotTheta: b.cot, cotThetaMin: 1, cotThetaMax: 2.5 };
  return p;
}

for (const b of dane.zakotwienie) {
  const w = analizuj(projekt(b));
  if (!w.ok) throw new Error(`${b.id}: ${w.uwagi[0]?.tresc}`);
  const konce = koncePrzyPrzegubach(w.model, w.analiza.sgn);
  const fyd = 500 / 1.15;
  for (const o of b.konce) {
    // Na lewo od przegubu ciągnie górne pręty wspornika, a na prawo dolne pręty belki.
    const k = konce.find((q) => q.pas === o.strona && q.znak === (o.strona === 'gora' ? -1 : 1));
    if (!k) { dodaj('siła przy przegubie', `${b.id} ${o.strona}`, NaN, o.przyPrzegubie); continue; }
    dodaj('siła przy przegubie', `${b.id} ${o.strona}`, k.F - k.odMomentu, o.przyPrzegubie);
    if (k.s === 0 && Math.abs(k.dostepne - o.jest) < 1e-6) {
      dodaj('l_bd i długość, która jest', `${b.id} ${o.strona} lbd`, k.lbd, o.lbd);
      dodaj('l_bd i długość, która jest', `${b.id} ${o.strona} jest`, k.dostepne, o.jest);
    }
    if (o.wytezenie !== null) dodaj('wykorzystanie najgorszego miejsca', `${b.id} ${o.strona}`, Math.max(k.lbd / k.dostepne, k.sigmaSd / fyd), o.wytezenie);
  }
  const najgorsze = Math.max(...b.konce.map((o) => o.wytezenie ?? Infinity));
  const s = w.analiza.sprawdzenia.find((q) => q.id === 'zakotwieniePrzyPrzegubie')!;
  if (Number.isFinite(najgorsze)) dodaj('wykorzystanie najgorszego miejsca', `${b.id} sprawdzenie`, s.wytezenie, najgorsze);
}

/** Pręt o długości `l` od `x0`, ze środkiem masy w odległości `s`. Wysokość 1 cm, więc przegub i środek masy leżą na jednej prostej. */
function pret(x0: number, l: number, s: number, masa: number, J: number, nieruchome = false): Cialo {
  const cy = 0.005;
  return {
    odX: x0, doX: x0 + l, nieruchome, prowadzona: null, masa, masaObciazenia: 0, cx: x0 + s, cy, J, beton: { cx: x0 + s, cy, J }, osiadle: { cx: x0 + s, J }, Jx: 1, blokuje: true,
    naroza: [{ x: x0, y: 0 }, { x: x0 + l, y: 0 }, { x: x0, y: 0.01 }, { x: x0 + l, y: 0.01 }], spod: [x0, x0 + l], sily: [], start: { dx: 0, dy: 0, obrot: 0 }, moment: 0, skret: 0,
  };
}

for (const w of dane.wahadla) {
  const przegub = (x: number, lewa: number): UkladRuchu['polaczenia'][number] => ({
    id: `${x}`, x, zwalnia: RODZAJE_PRZEGUBOW.przegub.zwalnia, lewa, prawa: lewa + 1, luz: [9, 9], a: { x, y: 0.005 }, b: { x, y: 0.005 }, h: 0.01, skret: null, beton: [x, x],
  });
  const uklad: UkladRuchu = {
    mechanizm: 'zginanie', uklad: 'swobodna', mnoznik: 1, zlacza: [], pekniecia: [], podpory: [], przesuwnaSciana: false, wozki: { lewy: null, prawy: null }, odbicia: [], naPretach: null,
    ciala: [pret(-1, 1, 0.5, 1000, 1000, true), pret(0, w.l1, w.s1, w.m1, w.J1), pret(w.l1, 2 * w.s2, w.s2, w.m2, w.J2)], polaczenia: [przegub(0, 0), przegub(w.l1, 1)],
  };
  const naKlatke = 21;
  const z = calkuj(uklad, { krok: 1 / 240 / naKlatke, naKlatke, klatki: 150, podloga: 100, h: 0.01, predkoscTloka: 0 });
  w.t.forEach((t, i) => {
    const k = Math.round(t * 240);
    for (const [cialo, kat] of [[1, w.kat1], [2, w.kat2]] as const) dodaj('kąty wahadeł', `${w.id} t=${t} część ${cialo}`, -z.ruch[cialo]![4 * k + 2]!, kat[i]!, 1);
  });
}

let zle = false;
console.log(`\nPrzegub: ${dane.zakotwienie.length} belek z prętami zakotwionymi przy przegubie i ${dane.wahadla.length} podwójnych wahadeł, wzory z normy i SciPy`);
for (const nazwa of Object.keys(TOLERANCJE) as Wielkosc[]) {
  const w = wpisy.filter((q) => q.wielkosc === nazwa).sort((p, q) => q.odchylka - p.odchylka);
  const poza = w.filter((q) => q.odchylka > TOLERANCJE[nazwa]);
  if (poza.length > 0 || w.length === 0) zle = true;
  const jako = (v: number) => `${(v * 100).toFixed(4)}%`;
  console.log([nazwa.padEnd(34), String(w.length).padStart(5), (w[0] ? jako(w[0].odchylka) : 'BRAK').padStart(10), `do ${jako(TOLERANCJE[nazwa])}`.padStart(12), String(poza.length).padStart(4), w[0]?.gdzie ?? ''].join('  '));
  for (const q of poza.slice(0, 6)) console.log(`      poza: ${q.gdzie}: silnik ${q.silnik.toPrecision(5)}, odniesienie ${q.odniesienie.toPrecision(5)}`);
}
console.log(zle ? '\nNIEZGODNE' : '\nZGODNE');
process.exit(zle ? 1 : 0);
