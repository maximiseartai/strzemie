/**
 * Porównuje rdzeń, charakterystyki, naprężenia od siły na mimośrodzie i strefę ściskaną z niezależnym rachunkiem w Pythonie (`rdzen.py`).
 *
 *   npx tsx weryfikacja/porownaj-rdzen.ts
 *
 * Kod wyjścia: 0 = wszystko w tolerancji, 1 = przekroczenie albo przekrój bez porównania.
 */
import { readFileSync } from 'node:fs';
import {
  charakterystyki, geometriaPrzekroju, przekrojSprezysty, rdzenPrzekroju, stanOdSily, strefaSciskana, wRdzeniu, type Przekroj, type Punkt,
} from '@strzemie/silnik';
import { przekrojTestowy } from '../pakiety/silnik/testy/przekroj-testowy.ts';

/** Ułamek wartości albo podanego wymiaru. Ustalone przed pierwszym porównaniem. Obie strony liczą dokładnie, więc zostaje sam błąd zaokrągleń. */
const TOLERANCJE = {
  A: 1e-6, 'środek ciężkości': 1e-6, I1: 1e-6, I2: 1e-6, 'kierunek osi głównych': 1e-5, 'pole rdzenia': 1e-6, 'wierzchołki rdzenia': 1e-6,
  'naprężenia w narożach': 1e-6, 'oś obojętna': 1e-6, 'siła w rdzeniu': 0, 'ξ_eff': 1e-5, 'ξ_eff,lim': 1e-6, 'ζ_eff': 1e-5,
} as const;
type Wielkosc = keyof typeof TOLERANCJE;

interface Przypadek {
  id: string;
  przekroj: Przekroj;
  prety: { As: number; y: number; z: number }[];
  alfaE: number;
  A: number; yc: number; zc: number; I1: number; I2: number; kat: number;
  rdzen: { pole: number; wierzcholki: [number, number][] };
  sila: { N: number; y: number; z: number; min: number; max: number; plaszczyzna: [number, number, number] };
  strefa: { xiEff: number; xiEffLim: number; zetaEff: number };
  gornePretyLiczone: boolean;
}

const wpisy: { wielkosc: Wielkosc; id: string; odchylka: number }[] = [];
const pole = (p: readonly Punkt[]) => Math.abs(p.reduce((s, a, i) => s + a.z * p[(i + 1) % p.length]!.y - p[(i + 1) % p.length]!.z * a.y, 0)) / 2;

function porownaj(q: Przypadek): void {
  const dodaj = (wielkosc: Wielkosc, silnik: number, odniesienie: number, skala = Math.abs(odniesienie)) =>
    wpisy.push({ wielkosc, id: q.id, odchylka: Number.isFinite(silnik) ? Math.abs(silnik - odniesienie) / skala : Infinity });
  const g = geometriaPrzekroju(q.przekroj);
  const p = przekrojSprezysty(g, q.alfaE === 1 ? undefined : { prety: q.prety, alfaE: q.alfaE });
  const c = charakterystyki(p);
  dodaj('A', p.A, q.A);
  dodaj('środek ciężkości', Math.hypot(p.yc - q.yc, p.zc - q.zc), 0, g.h);
  dodaj('I1', c.I1, q.I1);
  dodaj('I2', c.I2, q.I2);
  // Oś nie ma zwrotu, więc 90° i -90° to ten sam kierunek. Przy prawie równych momentach kierunek jest nieokreślony.
  if (c.I1 / c.I2 > 1.001) dodaj('kierunek osi głównych', Math.abs(Math.sin(((c.kat - q.kat) * Math.PI) / 180)), 0, 1);
  const rdzen = rdzenPrzekroju(p);
  dodaj('pole rdzenia', pole(rdzen), q.rdzen.pole);
  const najblizszy = (y: number, z: number, lista: readonly Punkt[]) => Math.min(...lista.map((v) => Math.hypot(v.y - y, v.z - z)));
  const odniesienie = q.rdzen.wierzcholki.map(([y, z]) => ({ y, z }));
  dodaj('wierzchołki rdzenia', Math.max(...odniesienie.map((v) => najblizszy(v.y, v.z, rdzen)), ...rdzen.map((v) => najblizszy(v.y, v.z, odniesienie))), 0, g.h);
  const s = stanOdSily(p, q.sila.N, q.sila);
  const skala = Math.max(Math.abs(q.sila.min), Math.abs(q.sila.max));
  dodaj('naprężenia w narożach', s.min, q.sila.min, skala);
  dodaj('naprężenia w narożach', s.max, q.sila.max, skala);
  const [e0, ky, kz] = q.sila.plaszczyzna;
  dodaj('oś obojętna', e0 + ky * s.os!.punkt.y + kz * s.os!.punkt.z, 0, skala);
  dodaj('siła w rdzeniu', Number(wRdzeniu(p, q.sila)), Number(q.sila.max <= 0), 1);
  const { model, sekcja } = przekrojTestowy(q.przekroj, { dol: [q.prety[0]!], gora: [q.prety[1]!], ...(q.gornePretyLiczone ? { strzemiona: { Asw: 100, Asw1: 50, rozstaw: 150 } } : {}) });
  const strefa = strefaSciskana(model, sekcja, 'dol')!;
  dodaj('ξ_eff', strefa.xiEff, q.strefa.xiEff);
  dodaj('ξ_eff,lim', strefa.xiEffLim, q.strefa.xiEffLim);
  dodaj('ζ_eff', strefa.zetaEff, q.strefa.zetaEff);
}

const przypadki = JSON.parse(readFileSync(new URL('./odniesienie/rdzen.json', import.meta.url), 'utf8')) as Przypadek[];
przypadki.forEach(porownaj);
let zle = 0;
for (const [wielkosc, tolerancja] of Object.entries(TOLERANCJE) as [Wielkosc, number][]) {
  const te = wpisy.filter((w) => w.wielkosc === wielkosc);
  const najgorszy = te.reduce((a, b) => (b.odchylka > a.odchylka ? b : a), { id: 'brak', odchylka: te.length === 0 ? Infinity : 0 });
  const ok = najgorszy.odchylka <= tolerancja;
  if (!ok) zle++;
  console.log(`${ok ? 'zgodne ' : 'BŁĄD   '} ${wielkosc.padEnd(24)} ${String(te.length).padStart(4)} porównań, największa odchyłka ${najgorszy.odchylka.toExponential(1)} (${najgorszy.id}), wolno ${tolerancja}`);
}
const wRdzeniuIle = przypadki.filter((q) => q.sila.max <= 0).length;
console.log(`${przypadki.length} przekrojów, w ${wRdzeniuIle} siła trafiła w rdzeń.`);
process.exit(zle > 0 ? 1 : 0);
