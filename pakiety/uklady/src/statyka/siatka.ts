/**
 * To, co się rozwiązuje: numery równań i macierz układu. Siatka nie wie, czym są pręty. Przyjmuje macierz dowolnego elementu
 * i numery ruchów, których ona dotyczy, więc element innego rodzaju dołącza się tak samo.
 */
import { sztywnosc } from '@strzemie/silnik';
import { RUCHY } from '../schemat.ts';
import type { Model } from '../model.ts';
import type { Osie } from '../osie.ts';
import { dodajElement, kolejnosc, profil, wlasne, type Profil } from './macierz.ts';

const R = 12;

export interface Siatka {
  /** Numer równania każdego z sześciu ruchów każdego węzła, w osiach węzła. -1 = ruch zablokowany. Węzły połączone łącznikiem mają wspólny numer. */
  rownanie: Int32Array;
  /** Sztywność podpory przy każdym ruchu, 0 = brak, nieskończoność = blokada. */
  podparcie: Float64Array;
  /** Który ruch jest zablokowany podporą i której: numer ruchu, przy którym ona stoi. -1 = żadną. Przez łącznik podpora trzyma też sąsiedni węzeł. */
  trzymany: Int32Array;
  profil: Profil;
  /** To samo co `rownanie`, tylko po 12 liczb na pręt. */
  ruchyPretow: Int32Array;
  /** Sztywne połączenia łączników od najdalszego do podpory: siła, której brakuje do równowagi ruchu `z`, przechodzi na ruch `na`. */
  przekazania: { lacznik: number; k: number; z: number; na: number }[];
}

export function zbudujSiatke({ wezly, prety, ruchy, laczniki }: Model): Siatka {
  const n = wezly.length;
  const sasiedzi: number[][] = Array.from({ length: n }, () => []);
  for (const { a, b } of [...prety.map((p) => ({ a: p.od, b: p.do })), ...laczniki]) {
    if (!sasiedzi[a]!.includes(b)) sasiedzi[a]!.push(b);
    if (!sasiedzi[b]!.includes(a)) sasiedzi[b]!.push(a);
  }
  const podparcie = new Float64Array(6 * n);
  wezly.forEach((w, i) => {
    if (w.podpora) for (let k = 0; k < 6; k++) podparcie[6 * i + k] = sztywnosc(w.podpora.wiezy[RUCHY[k]!]);
  });
  const { grupa, trzymany, przekazania } = polaczRuchy(laczniki, podparcie);
  const rownanie = new Int32Array(6 * n).fill(-1);
  let ile = 0;
  for (const i of kolejnosc(sasiedzi)) {
    // Węzeł, do którego nic nie dochodzi, nie bierze udziału w obliczeniach.
    if (sasiedzi[i]!.length === 0) continue;
    for (let k = 0; k < 6; k++) {
      const g = grupa[6 * i + k]!;
      if (!ruchy[k] || trzymany[g]! >= 0) continue;
      if (rownanie[g]! < 0) rownanie[g] = ile++;
      rownanie[6 * i + k] = rownanie[g]!;
    }
  }
  const ruchyPretow = new Int32Array(R * prety.length);
  prety.forEach(({ od, do: dokad }, p) => {
    for (let k = 0; k < 6; k++) {
      ruchyPretow[R * p + k] = rownanie[6 * od + k]!;
      ruchyPretow[R * p + 6 + k] = rownanie[6 * dokad + k]!;
    }
  });
  const od = Int32Array.from({ length: ile }, (_, i) => i);
  const polacz = (nr: ArrayLike<number>, a: number, b: number) => {
    let pierwszy = ile;
    for (let k = a; k < b; k++) if (nr[k]! >= 0 && nr[k]! < pierwszy) pierwszy = nr[k]!;
    for (let k = a; k < b; k++) if (nr[k]! >= 0 && pierwszy < od[nr[k]!]!) od[nr[k]!] = pierwszy;
  };
  for (let i = 0; i < n; i++) polacz(rownanie, 6 * i, 6 * i + 6);
  for (let p = 0; p < prety.length; p++) polacz(ruchyPretow, R * p, R * p + R);
  for (const { a, b } of laczniki) for (let k = 0; k < 6; k++) polacz([rownanie[6 * a + k]!, rownanie[6 * b + k]!], 0, 2);
  return { rownanie, podparcie, trzymany, profil: profil(od), ruchyPretow, przekazania };
}

/** Ruchy połączone sztywnym łącznikiem to jeden ruch. */
function polaczRuchy(laczniki: Model['laczniki'], podparcie: Float64Array): { grupa: Int32Array; trzymany: Int32Array; przekazania: Siatka['przekazania'] } {
  const ile = podparcie.length;
  const grupa = Int32Array.from({ length: ile }, (_, i) => i);
  const trzymany = new Int32Array(ile).fill(-1);
  const przekazania: Siatka['przekazania'] = [];
  const krawedzie = new Map<number, { lacznik: number; k: number; dokad: number }[]>();
  laczniki.forEach(({ a, b, sztywnosci }, lacznik) => {
    for (let k = 0; k < 6; k++) {
      if (sztywnosci[k] !== Infinity) continue;
      for (const [z, dokad] of [[6 * a + k, 6 * b + k], [6 * b + k, 6 * a + k]] as const) krawedzie.set(z, [...(krawedzie.get(z) ?? []), { lacznik, k, dokad }]);
    }
  });
  const widziane = new Set<number>();
  // Najpierw grupy, w których stoi podpora, żeby siły zeszły właśnie do niej.
  for (const start of [...krawedzie.keys()].sort((p, q) => Number(podparcie[q] === Infinity) - Number(podparcie[p] === Infinity) || Number(podparcie[q]! > 0) - Number(podparcie[p]! > 0))) {
    if (widziane.has(start)) continue;
    widziane.add(start);
    const kolejka = [start];
    const swoje: Siatka['przekazania'] = [];
    for (const i of kolejka) {
      grupa[i] = start;
      for (const { lacznik, k, dokad } of krawedzie.get(i)!) {
        if (widziane.has(dokad)) continue;
        widziane.add(dokad);
        kolejka.push(dokad);
        swoje.push({ lacznik, k, z: dokad, na: i });
      }
    }
    if (podparcie[start] === Infinity) for (const i of kolejka) trzymany[i] = start;
    przekazania.push(...swoje.reverse());
  }
  for (let i = 0; i < ile; i++) if (podparcie[i] === Infinity && trzymany[i]! < 0) trzymany[i] = i;
  return { grupa, trzymany, przekazania };
}

/** Osie pręta widziane z osi jego węzła. */
export function wOsiachWezla(pret: Osie, wezel: Osie | null): Osie {
  if (!wezel) return pret;
  const o = new Float64Array(9);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o[3 * i + j] = pret[3 * i]! * wezel[3 * j]! + pret[3 * i + 1]! * wezel[3 * j + 1]! + pret[3 * i + 2]! * wezel[3 * j + 2]!;
  return o;
}

/** Macierz pręta w osiach jego węzłów: Tᵀ·k·T. `A` i `B` to osie pręta widziane z początku i z końca. */
export function obrocMacierz(k: Float64Array, A: Osie, B: Osie): Float64Array {
  const wynik = new Float64Array(R * R);
  const os = [A, A, B, B];
  for (let bi = 0; bi < 4; bi++) {
    for (let bj = 0; bj <= bi; bj++) {
      const [P, Q] = [os[bi]!, os[bj]!];
      const [ri, rj] = [3 * bi, 3 * bj];
      for (let j = 0; j < 3; j++) {
        const [q0, q1, q2] = [Q[j]!, Q[3 + j]!, Q[6 + j]!];
        const w0 = k[ri * R + rj]! * q0 + k[ri * R + rj + 1]! * q1 + k[ri * R + rj + 2]! * q2;
        const w1 = k[(ri + 1) * R + rj]! * q0 + k[(ri + 1) * R + rj + 1]! * q1 + k[(ri + 1) * R + rj + 2]! * q2;
        const w2 = k[(ri + 2) * R + rj]! * q0 + k[(ri + 2) * R + rj + 1]! * q1 + k[(ri + 2) * R + rj + 2]! * q2;
        for (let i = 0; i < 3; i++) {
          const v = P[i]! * w0 + P[3 + i]! * w1 + P[6 + i]! * w2;
          wynik[(ri + i) * R + rj + j] = v;
          wynik[(rj + j) * R + ri + i] = v;
        }
      }
    }
  }
  return wynik;
}

/** Ruchy albo siły z osi węzłów do osi pręta, cztery trójki. */
export function doPreta(v: Float64Array, A: Osie, B: Osie, wynik: Float64Array): void {
  for (let b = 0; b < 4; b++) {
    const o = b < 2 ? A : B;
    for (let i = 0; i < 3; i++) wynik[3 * b + i] = o[3 * i]! * v[3 * b]! + o[3 * i + 1]! * v[3 * b + 1]! + o[3 * i + 2]! * v[3 * b + 2]!;
  }
}

/** W drugą stronę. */
export function zPreta(v: Float64Array, A: Osie, B: Osie, wynik: Float64Array): void {
  for (let b = 0; b < 4; b++) {
    const o = b < 2 ? A : B;
    for (let i = 0; i < 3; i++) wynik[3 * b + i] = o[i]! * v[3 * b]! + o[3 + i]! * v[3 * b + 1]! + o[6 + i]! * v[3 * b + 2]!;
  }
}

/** Obrót węzła, któremu nie opiera się żaden pręt ani podpora, bo wszystkie są tam połączone przegubami. */
export interface JalowyObrot {
  wezel: number;
  /** Oś w osiach węzła. */
  os: readonly [number, number, number];
  /** Sztywność, którą dostał, żeby miał równanie. Niczego poza sobą nie zmienia. */
  sztywnosc: number;
}

/**
 * Macierz układu z macierzy elementów, podpór i łączników sprężystych. Jałowe obroty dostają własną sprężynę: skoro nic nie stawia im oporu, to nic się z nimi nie wiąże
 * i sprężyna nie wpływa na resztę.
 * @param elementy macierze prętów w osiach węzłów, @param obroty największa sztywność obrotu pręta dochodzącego do węzła
 * @param znane jałowe obroty tego samego układu, gdy macierz nie jest już zwykłą sztywnością i sama ich nie pokaże
 */
export function zlozMacierz(
  siatka: Siatka, elementy: readonly Float64Array[], obroty: Float64Array, laczniki: Model['laczniki'], podpora: (sztywnosc: number) => number, znane?: readonly JalowyObrot[],
): { K: Float64Array; jalowe: JalowyObrot[] } {
  const { profil: p, ruchyPretow, rownanie, podparcie } = siatka;
  const K = new Float64Array(p.dlugosc);
  elementy.forEach((k, nr) => dodajElement(K, p, ruchyPretow, R * nr, k, R));
  for (let i = 0; i < rownanie.length; i++) {
    const r = rownanie[i]!;
    if (r >= 0 && podparcie[i]! > 0) K[p.adres[r]! + r]! += podpora(podparcie[i]!);
  }
  for (const { a, b, sztywnosci } of laczniki) {
    for (let k = 0; k < 6; k++) {
      if (sztywnosci[k] === 0 || sztywnosci[k] === Infinity) continue;
      const s = podpora(sztywnosci[k]!);
      dodajElement(K, p, Int32Array.of(rownanie[6 * a + k]!, rownanie[6 * b + k]!), 0, Float64Array.of(s, -s, -s, s), 2);
    }
  }
  if (znane) {
    for (const { wezel, os, sztywnosc } of znane) {
      for (let a = 0; a < 3; a++) {
        for (let b = 0; b < 3; b++) {
          const [i, j] = [rownanie[6 * wezel + 3 + a]!, rownanie[6 * wezel + 3 + b]!];
          if (j >= 0 && j <= i) K[p.adres[i]! + j]! += sztywnosc * os[a]! * os[b]!;
        }
      }
    }
    return { K, jalowe: [...znane] };
  }
  const jalowe: JalowyObrot[] = [];
  for (let w = 0; w < obroty.length; w++) {
    // Węzeł bez zginanych prętów nie ma się do czego porównać, więc każda sprężyna jest dobra.
    const wzor = obroty[w]! || 1;
    const nr = [0, 1, 2].filter((k) => rownanie[6 * w + 3 + k]! >= 0);
    if (nr.length === 0) continue;
    const wyraz = (a: number, b: number) => {
      const [i, j] = [rownanie[6 * w + 3 + Math.max(a, b)]!, rownanie[6 * w + 3 + Math.min(a, b)]!];
      return p.adres[i]! + j;
    };
    for (const os of bezOporu(nr, (a, b) => K[wyraz(a, b)]! / wzor)) {
      jalowe.push({ wezel: w, os, sztywnosc: wzor });
      for (const a of nr) for (const b of nr) if (b <= a) K[wyraz(a, b)]! += wzor * os[a]! * os[b]!;
    }
  }
  return { K, jalowe };
}

const BEZ_OPORU = 1e-9;

/** Kierunki, w których mały blok macierzy jest zerem. @param nr które z trzech obrotów mają równanie */
function bezOporu(nr: readonly number[], k: (a: number, b: number) => number): (readonly [number, number, number])[] {
  const jednostkowy = (i: number): readonly [number, number, number] => [Number(i === 0), Number(i === 1), Number(i === 2)];
  if (nr.every((a) => k(a, a) < BEZ_OPORU)) return nr.map(jednostkowy);
  // Zwykły węzeł ramy: po odjęciu poprzednich na przekątnej zawsze coś zostaje.
  const m = nr.map((a) => nr.map((b) => k(a, b)));
  let caly = true;
  const e = m.map((w) => [...w]);
  for (let i = 0; i < nr.length && caly; i++) {
    if (e[i]![i]! < 100 * BEZ_OPORU) caly = false;
    else for (let a = i + 1; a < nr.length; a++) for (let b = i + 1; b < nr.length; b++) e[a]![b]! -= (e[a]![i]! * e[i]![b]!) / e[i]![i]!;
  }
  if (caly) return [];
  return wlasne(m).filter(({ wartosc }) => wartosc < BEZ_OPORU).map(({ wektor }) => {
    const os: [number, number, number] = [0, 0, 0];
    nr.forEach((a, i) => { os[a] = wektor[i]!; });
    return os;
  });
}
