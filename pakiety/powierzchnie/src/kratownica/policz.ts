/**
 * Model kratownicowy ściany (strut and tie), PN-EN 1992-1-1, 5.6.4 i 6.5: siły w prętach, zbrojenie ściągów, naprężenia w krzyżulcach i węzłach.
 *
 * Kratownica nie musi być sztywna. Wystarczy, że jest w równowadze z tym jednym obciążeniem, i dlatego zwykły solver ram by ją odrzucił.
 * Gdy równowagi brakuje, wynik mówi, w którym węźle i jakiej siły.
 */
import type { Krok, Uwaga } from '@strzemie/silnik';
import { rozwiazPelny } from '../mes/rownania.ts';
import { glowne, type PoleNaprezen } from '../pole.ts';
import { CIEZAR, odlegloscOdcinkow, type Kratownica, type ObciazenieTarczy, type Punkt, type Tarcza, type WezelKratownicy } from '../schemat.ts';
import { krawedzieKsztaltu, naKrawedzi, wBetonie, zakresNaKrawedzi, type Krawedz } from '../siatka/index.ts';
import { kierunek } from '../tarcza.ts';
import { wytrzymalosci } from '../zbrojenie.ts';

export type RodzajWezla = 'CCC' | 'CCT' | 'CTT';

export interface PretKratownicy {
  id: string;
  od: string;
  do: string;
  /** m. */
  dlugosc: number;
  /** kN, dodatnia = ściąg, ujemna = krzyżulec. */
  N: number;
  /** Zbrojenie ściągu, cm², i liczba prętów o średnicy z dokumentu. `null` przy krzyżulcu. */
  sciag: { As: number; prety: number } | null;
  /** Naprężenie krzyżulca w węższym końcu, MPa. `null`, gdy żaden koniec nie leży przy podporze ani pod siłą: tam beton ma miejsce, żeby się rozłożyć. */
  krzyzulec: { szerokosc: number; sigma: number; granica: number; wytezenie: number; /** Siła, która rozpycha go w poprzek, kN, 6.5.3(3). */ rozrywanie: number } | null;
  /** O ile stopni pręt odchodzi od kierunku głównego w sprężystej ścianie. `null` bez pola naprężeń. */
  odchylenie: number | null;
}

export interface WezelPoliczony extends Punkt {
  id: string;
  rodzaj: RodzajWezla;
  /** Siła, z którą obciążenia i podpory działają na węzeł, kN, w prawo i w górę. */
  sila: { x: number; y: number };
  /** Reakcja podpory, część tej siły. */
  reakcja: { x: number; y: number };
  /** Ile brakuje do równowagi, kN. */
  brakuje: { x: number; y: number };
  /** Docisk w węźle przy podporze albo pod siłą. `null` w środku ściany. */
  docisk: { /** mm. */ a1: number; u: number; /** MPa, największe z naprężeń na bokach węzła. */ sigma: number; granica: number; wytezenie: number } | null;
}

export interface PoliczonaKratownica {
  prety: PretKratownicy[];
  wezly: WezelPoliczony[];
  /** Czy każdy węzeł jest w równowadze z dokładnością do 1% obciążenia. */
  wRownowadze: boolean;
  /** Stal ściągów bez zakotwień, kg. Lepsza kratownica potrzebuje jej mniej. */
  masaSciagow: number;
  uwagi: Uwaga[];
  /** Obliczenia do pokazania krok po kroku. */
  kroki: Krok[];
}

/** Ile razy krzyżulec jest sztywniejszy od ściągu, gdy oba są w pełni wykorzystane. Rozdziela siły tylko w kratownicy statycznie niewyznaczalnej. */
const SZTYWNIEJSZY = 6;
/** Mniejszą siłą, niż ta część obciążenia, się nie zajmujemy. */
const NIEISTOTNA = 1e-6;
const NIEZROWNOWAZONA = 0.01;
/** Bardziej płaskiego krzyżulca względem ściągu nie prowadzi się, bo w węźle nie zgadzają się odkształcenia. ACI 318-19, 23.2.7. */
const NAJPLASTSZY = 25;

/** Siła jednego obciążenia i to, jak przechodzi na węzły. */
interface Przylozona { wezel: number; x: number; y: number; /** Długość krawędzi, z której się zbiera, m. */ a: number; krawedz: Krawedz }

/** Miejsce na krawędzi, w które trafia prosta przez węzeł wzdłuż kierunku siły. */
function rzut(w: Punkt, k: Krawedz, [dx, dy]: readonly [number, number]): number {
  const [ux, uy] = [(k.b.x - k.a.x) / k.dlugosc, (k.b.y - k.a.y) / k.dlugosc];
  const m = ux * dy - uy * dx;
  // Siła wzdłuż krawędzi nigdy w nią nie trafi, więc zostaje zwykły rzut.
  if (Math.abs(m) < 0.05) return (w.x - k.a.x) * ux + (w.y - k.a.y) * uy;
  return ((w.x - k.a.x) * dy - (w.y - k.a.y) * dx) / m;
}

/** Funkcje dachowe na węzłach, a za skrajnymi przedłużone prosto. Wypadkowa sił i jej położenie zostają dokładnie te same. */
function udzialy(miejsca: readonly number[], s: number): number[] {
  const kolej = miejsca.map((_, i) => i).sort((a, b) => miejsca[a]! - miejsca[b]!);
  const wynik = miejsca.map(() => 0);
  if (kolej.length === 1) { wynik[0] = 1; return wynik; }
  let j = 0;
  while (j < kolej.length - 2 && miejsca[kolej[j + 1]!]! < s) j++;
  const [a, b] = [kolej[j]!, kolej[j + 1]!];
  const l = miejsca[b]! - miejsca[a]!;
  const t = l > 1e-6 ? (s - miejsca[a]!) / l : 0.5;
  wynik[a] = 1 - t;
  wynik[b] = t;
  return wynik;
}

const PROBEK = 200;

function przylozone(o: ObciazenieTarczy, m: number, k: Krawedz, wezly: readonly WezelKratownicy[], nr: readonly number[]): Przylozona[] {
  const [kx, ky] = kierunek(o.pochylenie);
  const [od, dokad] = zakresNaKrawedzi(o, k.dlugosc);
  const miejsca = nr.map((i) => rzut(wezly[i]!, k, [kx, ky]));
  const sily = nr.map(() => 0);
  const ds = (dokad - od) / PROBEK;
  for (let i = 0; i < PROBEK; i++) {
    const t = (i + 0.5) / PROBEK;
    const q = o.rodzaj === 'sila' ? o.P / (dokad - od) : o.q + ((o.q2 ?? o.q) - o.q) * t;
    udzialy(miejsca, od + t * (dokad - od)).forEach((v, j) => { sily[j]! += v * q * ds; });
  }
  const suma = sily.reduce((a, b) => a + b, 0);
  return nr.map((wezel, j) => ({ wezel, x: m * sily[j]! * kx, y: m * sily[j]! * ky, a: suma === 0 ? 0 : Math.abs(sily[j]! / suma) * (dokad - od), krawedz: k }));
}

/** Ciężar ściany na węzły: pionowe paski rozdzielone funkcjami dachowymi. */
function ciezarNaWezly(p: Tarcza, wezly: readonly WezelKratownicy[], nr: readonly number[]): { wezel: number; y: number }[] {
  const boki = krawedzieKsztaltu(p);
  const [x0, x1] = [Math.min(...p.obrys.map((n) => n.x)), Math.max(...p.obrys.map((n) => n.x))];
  const dx = (x1 - x0) / PROBEK;
  const sily = nr.map(() => 0);
  for (let i = 0; i < PROBEK; i++) {
    const x = x0 + (i + 0.5) * dx;
    const y = boki.flatMap((k) => {
      if (k.kolo) { const c = k.kolo.r ** 2 - (x - k.kolo.x) ** 2; return c > 0 ? [k.kolo.y - Math.sqrt(c), k.kolo.y + Math.sqrt(c)] : []; }
      return k.a.x > x !== k.b.x > x ? [k.a.y + ((x - k.a.x) / (k.b.x - k.a.x)) * (k.b.y - k.a.y)] : [];
    }).sort((a, b) => a - b);
    let h = 0;
    for (let j = 0; j + 1 < y.length; j += 2) h += y[j + 1]! - y[j]!;
    udzialy(nr.map((n) => wezly[n]!.x), x).forEach((v, j) => { sily[j]! += (v * h * dx * p.materialy.ciezar * p.grubosc) / 1000; });
  }
  return nr.map((wezel, j) => ({ wezel, y: -sily[j]! }));
}

/**
 * @param mnozniki przy każdym przypadku obciążenia, zwykle jedna z `kombinacjeSgn`
 * @param pole naprężenia w sprężystej ścianie w tej samej kombinacji. Mówią, czy beton w poprzek krzyżulca jest rozciągany, i jak daleko kratownica od nich odeszła
 */
export function policzKratownice(p: Tarcza, mnozniki: readonly number[], { wezly, prety }: Kratownica, pole: PoleNaprezen | null = null): PoliczonaKratownica {
  const n = wezly.length;
  const krawedzie = new Map(krawedzieKsztaltu(p).map((k) => [k.id, k]));
  const m = new Map(p.przypadki.map((v, i) => [v.id, mnozniki[i]!]));
  const uwagi: Uwaga[] = [];
  const przypiete = (id: string) => wezly.flatMap((w, i) => (w.na?.includes(id) ? [i] : []));

  // --- Obciążenia ---
  const F = new Float64Array(2 * n);
  const naWezlach: Przylozona[] = [];
  for (const o of p.obciazenia) {
    if (m.get(o.przypadek) === 0) continue;
    const nr = przypiete(o.id);
    if (nr.length === 0) { uwagi.push({ poziom: 'blad', pole: 'kratownica', tresc: `Żaden węzeł nie przejmuje obciążenia ${o.nazwa ?? o.id}.` }); continue; }
    naWezlach.push(...przylozone(o, m.get(o.przypadek)!, krawedzie.get(o.krawedz)!, wezly, nr));
  }
  for (const v of naWezlach) { F[2 * v.wezel]! += v.x; F[2 * v.wezel + 1]! += v.y; }
  const mnoznikCiezaru = p.przypadki.reduce((s, v, i) => s + (v.ciezarWlasny ? mnozniki[i]! : 0), 0);
  if (mnoznikCiezaru !== 0) {
    const nr = przypiete(CIEZAR);
    if (nr.length === 0) uwagi.push({ poziom: 'blad', pole: 'kratownica', tresc: 'Żaden węzeł nie przejmuje ciężaru ściany.' });
    else for (const v of ciezarNaWezly(p, wezly, nr)) F[2 * v.wezel + 1]! += mnoznikCiezaru * v.y;
  }
  const calosc = F.reduce((s, v) => s + Math.abs(v), 0);

  // --- Siły w prętach ---
  const nrWezla = new Map(wezly.map((w, i) => [w.id, i]));
  const geometria = prety.map((r) => {
    const [a, b] = [nrWezla.get(r.od)!, nrWezla.get(r.do)!];
    const [dx, dy] = [wezly[b]!.x - wezly[a]!.x, wezly[b]!.y - wezly[a]!.y];
    const l = Math.max(Math.hypot(dx, dy), 1e-6);
    return { a, b, l, c: dx / l, s: dy / l };
  });
  const trzymany = new Uint8Array(2 * n);
  for (const v of p.podpory) for (const i of przypiete(v.id)) { if (v.x !== 'wolny') trzymany[2 * i] = 1; if (v.y !== 'wolny') trzymany[2 * i + 1] = 1; }
  let N = prety.map(() => 0);
  let sztywnosci = prety.map(() => 1);
  let R = new Float64Array(2 * n);
  for (let raz = 0; raz < 12; raz++) {
    const K = new Float64Array(4 * n * n);
    const dodaj = (i: number, j: number, v: number) => { K[i * 2 * n + j]! += v; };
    geometria.forEach(({ a, b, l, c, s }, r) => {
      const k = sztywnosci[r]! / l;
      const wiersz = [[2 * a, -c], [2 * a + 1, -s], [2 * b, c], [2 * b + 1, s]] as const;
      for (const [i, vi] of wiersz) for (const [j, vj] of wiersz) dodaj(i, j, k * vi * vj);
    });
    let najwieksza = 0;
    for (let i = 0; i < 2 * n; i++) najwieksza = Math.max(najwieksza, K[i * 2 * n + i]!);
    // Ruch bez oporu dostaje znikomą sprężynę. Siła, której nie ma kto przejąć, zostaje wtedy jako brak równowagi.
    for (let i = 0; i < 2 * n; i++) dodaj(i, i, najwieksza * (trzymany[i] ? 1e6 : 1e-9));
    const u = rozwiazPelny(K, 2 * n, F)!;
    N = geometria.map(({ a, b, l, c, s }, r) => (sztywnosci[r]! / l) * (c * (u[2 * b]! - u[2 * a]!) + s * (u[2 * b + 1]! - u[2 * a + 1]!)));
    R = u.map((v, i) => (trzymany[i] ? -v * najwieksza * 1e6 : 0));
    const nowe = N.map((v) => (v < 0 ? SZTYWNIEJSZY : 1));
    if (nowe.every((v, i) => v === sztywnosci[i])) break;
    sztywnosci = nowe;
  }

  // --- Węzły ---
  const w = wytrzymalosci(p);
  const niPrim = 1 - w.beton.fck / 250;
  const przyWezle = wezly.map((_, i) => geometria.flatMap(({ a, b, c, s }, r) => (a === i ? [{ r, c, s }] : b === i ? [{ r, c: -c, s: -s }] : [])).filter(({ r }) => Math.abs(N[r]!) > NIEISTOTNA * calosc));
  const krawedzDocisku: (Krawedz | null)[] = [];
  const policzone = wezly.map((v, i): WezelPoliczony => {
    const sciagi = przyWezle[i]!.filter(({ r }) => N[r]! > 0);
    const kierunki = sciagi.filter((q, j) => sciagi.findIndex((z) => Math.abs(z.c * q.s - z.s * q.c) < 0.17) === j).length;
    const rodzaj: RodzajWezla = kierunki === 0 ? 'CCC' : kierunki === 1 ? 'CCT' : 'CTT';
    const granica = { CCC: 1, CCT: 0.85, CTT: 0.75 }[rodzaj] * niPrim * w.fcd;
    let [bx, by] = [F[2 * i]! + R[2 * i]!, F[2 * i + 1]! + R[2 * i + 1]!];
    const sila = { x: bx, y: by };
    for (const { r, c, s } of przyWezle[i]!) { bx += N[r]! * c; by += N[r]! * s; }
    const docisk = dociskWezla(p, i, wezly, krawedzie, naWezlach, R, przypiete);
    krawedzDocisku.push(docisk?.krawedz ?? null);
    return {
      id: v.id, x: v.x, y: v.y, rodzaj, sila, reakcja: { x: R[2 * i]!, y: R[2 * i + 1]! }, brakuje: { x: -bx, y: -by },
      docisk: docisk && { a1: docisk.a1, u: docisk.u, sigma: (1000 * docisk.F) / (docisk.a1 * p.grubosc), granica, wytezenie: (1000 * docisk.F) / (docisk.a1 * p.grubosc) / granica },
    };
  });

  // --- Pręty ---
  const wyniki = prety.map((r, j): PretKratownicy => {
    const g = geometria[j]!;
    const sila = N[j]!;
    const srodek = { x: (wezly[g.a]!.x + wezly[g.b]!.x) / 2, y: (wezly[g.a]!.y + wezly[g.b]!.y) / 2 };
    const wspolne = { id: r.id, od: r.od, do: r.do, dlugosc: g.l, N: sila, odchylenie: odchylenie(pole, wezly[g.a]!, wezly[g.b]!, sila) };
    if (sila >= 0) {
      const As = (10 * sila) / w.fyd;
      return { ...wspolne, sciag: { As, prety: Math.ceil(As / ((Math.PI * p.zbrojenie.srednica ** 2) / 400) - 1e-9) }, krzyzulec: null };
    }
    let szerokosc = Infinity;
    let granicaWezla = Infinity;
    for (const i of [g.a, g.b]) {
      const v = policzone[i]!;
      const k = krawedzDocisku[i];
      if (!v.docisk || !k) continue;
      const wzdluz = (q: { c: number; s: number }) => Math.abs(q.c * (k.b.x - k.a.x) + q.s * (k.b.y - k.a.y)) / k.dlugosc;
      const wPoprzek = (q: { c: number; s: number }) => Math.sqrt(Math.max(0, 1 - wzdluz(q) ** 2));
      // Kilka krzyżulców dzieli się dociskiem w stosunku tego, co na niego przenoszą.
      const razem = przyWezle[i]!.reduce((s, q) => s + (N[q.r]! < 0 ? -N[q.r]! * wPoprzek(q) : 0), 0);
      const udzial = razem > 0 ? (-sila * wPoprzek(g)) / razem : 1;
      const a2 = udzial * v.docisk.a1 * wPoprzek(g) + v.docisk.u * wzdluz(g);
      const sigma = (-1000 * sila) / (a2 * p.grubosc);
      v.docisk.sigma = Math.max(v.docisk.sigma, sigma);
      v.docisk.wytezenie = v.docisk.sigma / v.docisk.granica;
      if (a2 < szerokosc) { szerokosc = a2; granicaWezla = v.docisk.granica; }
    }
    if (szerokosc === Infinity) return { ...wspolne, sciag: null, krzyzulec: null };
    const s = pole?.(srodek.x, srodek.y);
    const wPoprzek = s ? s[0] * g.s ** 2 + s[1] * g.c ** 2 - 2 * s[2] * g.c * g.s : 1;
    const granica = Math.min(granicaWezla, wPoprzek > 0 ? 0.6 * niPrim * w.fcd : w.fcd);
    const sigma = (-1000 * sila) / (szerokosc * p.grubosc);
    const rozrywanie = (Math.max(0, 1 - (0.7 * szerokosc) / (500 * g.l)) * -sila) / 4;
    return { ...wspolne, sciag: null, krzyzulec: { szerokosc, sigma, granica, wytezenie: sigma / granica, rozrywanie } };
  });

  // --- Co jest nie tak ---
  const wRownowadze = uwagi.length === 0 && policzone.every((v) => Math.hypot(v.brakuje.x, v.brakuje.y) <= NIEZROWNOWAZONA * calosc);
  const pl = (v: number) => String(Math.round(Math.abs(v))).replace('.', ',');
  for (const v of policzone) {
    if (Math.hypot(v.brakuje.x, v.brakuje.y) <= NIEZROWNOWAZONA * calosc) continue;
    const [poziomo, pionowo] = [Math.abs(v.brakuje.x) > NIEZROWNOWAZONA * calosc / 2, Math.abs(v.brakuje.y) > NIEZROWNOWAZONA * calosc / 2];
    const czego = [...(poziomo ? [`${pl(v.brakuje.x)} kN w ${v.brakuje.x > 0 ? 'prawo' : 'lewo'}`] : []), ...(pionowo ? [`${pl(v.brakuje.y)} kN w ${v.brakuje.y > 0 ? 'górę' : 'dół'}`] : [])].join(' i ');
    uwagi.push({ poziom: 'blad', pole: `kratownica.wezly.${nrWezla.get(v.id)!}`, tresc: `Węzeł ${v.id} nie jest w równowadze, brakuje ${czego}. Przesuń go albo dodaj pręt.` });
  }
  geometria.forEach(({ a, b }, j) => {
    if (!wScianie(p, [...krawedzie.values()], wezly[a]!, wezly[b]!)) uwagi.push({ poziom: 'blad', pole: `kratownica.prety.${j}`, tresc: `Pręt między ${wezly[a]!.id} i ${wezly[b]!.id} wychodzi z betonu.` });
  });
  przyWezle.forEach((lista, i) => {
    const plaski = lista.some((k) => N[k.r]! < 0 && lista.some((t) => N[t.r]! > 0 && k.c * t.c + k.s * t.s > Math.cos((NAJPLASTSZY * Math.PI) / 180)));
    if (plaski) uwagi.push({ poziom: 'ostrzezenie', pole: `kratownica.wezly.${i}`, tresc: `W węźle ${wezly[i]!.id} krzyżulec biegnie prawie wzdłuż ściągu. Kąt powinien mieć co najmniej ${NAJPLASTSZY}°.` });
  });
  for (const v of policzone) if (v.docisk && v.docisk.wytezenie > 1) uwagi.push({ poziom: 'blad', pole: `kratownica.wezly.${nrWezla.get(v.id)!}`, tresc: `W węźle ${v.id} beton się miażdży, wykorzystane ${Math.round(100 * v.docisk.wytezenie)}%. Poszerz podparcie albo pogrub ścianę.` });
  return {
    prety: wyniki, wezly: policzone, wRownowadze, uwagi, kroki: krokiKratownicy(p, wyniki, policzone),
    masaSciagow: wyniki.reduce((s, r) => s + (r.sciag ? r.sciag.As * r.dlugosc * 0.785 : 0), 0),
  };
}

/** Bok węzła, którym dociska go podpora albo siła, i wysokość węzła: dwie odległości od tej krawędzi. */
function dociskWezla(
  p: Tarcza, i: number, wezly: readonly WezelKratownicy[], krawedzie: ReadonlyMap<string, Krawedz>, naWezlach: readonly Przylozona[], R: Float64Array, przypiete: (id: string) => number[],
): { a1: number; u: number; F: number; krawedz: Krawedz } | null {
  const odKrawedzi = (k: Krawedz): number => Math.abs((wezly[i]!.x - k.a.x) * (k.b.y - k.a.y) - (wezly[i]!.y - k.a.y) * (k.b.x - k.a.x)) / k.dlugosc;
  const wPoprzek = (k: Krawedz, x: number, y: number) => Math.abs(x * (k.b.y - k.a.y) - y * (k.b.x - k.a.x)) / k.dlugosc;
  for (const v of p.podpory) {
    if (!wezly[i]!.na?.includes(v.id)) continue;
    const k = krawedzie.get(v.krawedz)!;
    const [od, dokad] = zakresNaKrawedzi(v, k.dlugosc);
    const nr = przypiete(v.id);
    const razem = nr.reduce((s, j) => s + wPoprzek(k, R[2 * j]!, R[2 * j + 1]!), 0);
    const F = wPoprzek(k, R[2 * i]!, R[2 * i + 1]!);
    // Podpora, która ciągnie, niczego nie dociska.
    const srodek = naKrawedzi(k, (od + dokad) / 2);
    const doSrodka = (wezly[i]!.x - srodek.x) * R[2 * i]! + (wezly[i]!.y - srodek.y) * R[2 * i + 1]!;
    if (razem <= 0 || F <= 0 || doSrodka < 0) continue;
    return { a1: (1000 * (dokad - od) * F) / razem, u: 2000 * odKrawedzi(k), F, krawedz: k };
  }
  const sily = naWezlach.filter((v) => v.wezel === i && v.a > 0);
  const najwieksza = sily.reduce<Przylozona | null>((naj, v) => (!naj || wPoprzek(v.krawedz, v.x, v.y) > wPoprzek(naj.krawedz, naj.x, naj.y) ? v : naj), null);
  if (!najwieksza) return null;
  const k = najwieksza.krawedz;
  // Obciążenie zawieszone odrywa się od krawędzi, zamiast ją dociskać.
  if ((wezly[i]!.x - k.a.x) * najwieksza.x + (wezly[i]!.y - k.a.y) * najwieksza.y - (najwieksza.x * (k.b.x - k.a.x) + najwieksza.y * (k.b.y - k.a.y)) * (((wezly[i]!.x - k.a.x) * (k.b.x - k.a.x) + (wezly[i]!.y - k.a.y) * (k.b.y - k.a.y)) / k.dlugosc ** 2) <= 0) return null;
  return { a1: 1000 * najwieksza.a, u: 2000 * odKrawedzi(k), F: wPoprzek(k, najwieksza.x, najwieksza.y), krawedz: k };
}

/** Średni kąt między prętem a kierunkiem głównym jego znaku, ważony tym, jak bardzo ten kierunek jest wyraźny. */
function odchylenie(pole: PoleNaprezen | null, a: Punkt, b: Punkt, N: number): number | null {
  if (!pole || N === 0) return null;
  const kat = Math.atan2(b.y - a.y, b.x - a.x);
  let [suma, wagi] = [0, 0];
  for (let i = 0; i < 12; i++) {
    const t = (i + 0.5) / 12;
    const s = pole(a.x + t * (b.x - a.x), a.y + t * (b.y - a.y));
    if (!s) continue;
    const g = glowne(...s);
    const waga = g.s1 - g.s2;
    const roznica = Math.asin(Math.min(1, Math.abs(Math.sin(kat - g.kat - (N < 0 ? Math.PI / 2 : 0)))));
    suma += waga * roznica;
    wagi += waga;
  }
  return wagi > 0 ? ((suma / wagi) * 180) / Math.PI : null;
}

/** Czy odcinek biegnie w betonie: nie przecina żadnej krawędzi i leży po właściwej stronie. */
export function wScianie(p: Tarcza, krawedzie: readonly Krawedz[], a: Punkt, b: Punkt): boolean {
  const srodek = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  if (![a, b, srodek].every((q) => wBetonie(p, q))) return false;
  return krawedzie.every((k) => {
    if (!k.kolo) return odlegloscOdcinkow(a, b, k.a, k.b) > 1e-6;
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const t = Math.max(0, Math.min(1, ((k.kolo.x - a.x) * dx + (k.kolo.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(a.x + t * dx - k.kolo.x, a.y + t * dy - k.kolo.y) > k.kolo.r;
  });
}

const tex = (v: number, miejsca = 0): string => v.toFixed(miejsca).replace('.', '{,}');

/** Trzy sprawdzenia, które decydują: najmocniejszy ściąg, najbardziej wytężony węzeł i najbardziej wytężony krzyżulec. */
function krokiKratownicy(p: Tarcza, prety: readonly PretKratownicy[], wezly: readonly WezelPoliczony[]): Krok[] {
  const { fcd, fyd, beton: { fck } } = wytrzymalosci(p);
  const kroki: Krok[] = [];
  const sciag = prety.reduce<PretKratownicy | null>((naj, r) => (r.sciag && r.N > (naj?.N ?? 0) ? r : naj), null);
  if (sciag?.sciag) kroki.push({
    symbol: 'A_s', nazwa: `Ściąg ${sciag.od}–${sciag.do}`, opis: 'Całą siłę ściągu przejmują pręty. Muszą być zakotwione w węzłach na obu końcach.', punkt: '6.5.3(1)', jednostka: 'mm²',
    wzor: String.raw`A_s = \frac{F_{td}}{f_{yd}}`, podstawienie: String.raw`\frac{${tex(sciag.N)} \cdot 10^3}{${tex(fyd)}}`, wynik: 100 * sciag.sciag.As,
  });
  const wezel = wezly.reduce<WezelPoliczony | null>((naj, v) => (v.docisk && v.docisk.wytezenie > (naj?.docisk?.wytezenie ?? 0) ? v : naj), null);
  if (wezel?.docisk) {
    const k = { CCC: ['k_1', 1, '(6.60)'], CCT: ['k_2', 0.85, '(6.61)'], CTT: ['k_3', 0.75, '(6.62)'] }[wezel.rodzaj] as [string, number, string];
    kroki.push({
      symbol: String.raw`\sigma_{Rd,max}`, nazwa: `Wytrzymałość węzła ${wezel.id}`, punkt: `6.5.4(4) ${k[2]}`, jednostka: 'MPa',
      opis: { CCC: 'W węźle spotykają się same krzyżulce.', CCT: 'W węźle kotwi się ściąg w jednym kierunku.', CTT: 'W węźle kotwią się ściągi w dwóch kierunkach.' }[wezel.rodzaj],
      wzor: String.raw`${k[0]} \cdot (1 - \frac{f_{ck}}{250}) \cdot f_{cd}`, podstawienie: String.raw`${tex(k[1], 2)} \cdot (1 - \frac{${tex(fck)}}{250}) \cdot ${tex(fcd, 1)}`, wynik: wezel.docisk.granica,
    });
  }
  const krzyzulec = prety.reduce<PretKratownicy | null>((naj, r) => (r.krzyzulec && r.krzyzulec.wytezenie > (naj?.krzyzulec?.wytezenie ?? 0) ? r : naj), null);
  if (krzyzulec?.krzyzulec) kroki.push({
    symbol: String.raw`\sigma_{c}`, nazwa: `Krzyżulec ${krzyzulec.od}–${krzyzulec.do}`, opis: 'Naprężenie w najwęższym miejscu, czyli przy węźle. Dalej krzyżulec ma miejsce, żeby się rozłożyć.', punkt: '6.5.2, rys. 6.27', jednostka: 'MPa',
    wzor: String.raw`\sigma_c = \frac{F_{cd}}{a_2 \cdot t}`, podstawienie: String.raw`\frac{${tex(-krzyzulec.N)} \cdot 10^3}{${tex(krzyzulec.krzyzulec.szerokosc)} \cdot ${tex(p.grubosc)}}`, wynik: krzyzulec.krzyzulec.sigma,
  });
  return kroki;
}
