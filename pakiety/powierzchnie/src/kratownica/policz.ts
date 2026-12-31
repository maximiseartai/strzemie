/**
 * Model kratownicowy ściany (strut and tie), PN-EN 1992-1-1, 5.6.4 i 6.5: siły w prętach, zbrojenie ściągów, naprężenia w krzyżulcach i węzłach.
 *
 * Kratownica nie musi być sztywna. Wystarczy, że jest w równowadze z tym jednym obciążeniem, i dlatego zwykły solver ram by ją odrzucił.
 * Gdy równowagi brakuje, wynik mówi, w którym węźle i jakiej siły. Przy kilku kombinacjach każdy pręt dostaje największą siłę ze wszystkich,
 * w których kratownica stoi, a o pierwszej, w której nie stoi, wynik mówi osobno.
 */
import { wgNormy, type Krok, type KrokRachunku, type Uwaga } from '@strzemie/silnik';
import { rozwiazPelny } from '../mes/rownania.ts';
import { glowne, type PoleNaprezen } from '../pole.ts';
import { CIEZAR, odlegloscOdcinkow, type Kratownica, type ObciazenieTarczy, type Punkt, type Tarcza, type WezelKratownicy } from '../schemat.ts';
import { krawedzieKsztaltu, naKrawedzi, wBetonie, zakresNaKrawedzi, type Krawedz } from '../siatka/index.ts';
import { kierunek } from '../tarcza.ts';
import { wytrzymalosci } from '../zbrojenie.ts';
import { pl as plWspolne, tex as texWspolny } from '@strzemie/silnik/zapis';

export type RodzajWezla = 'CCC' | 'CCT' | 'CTT';

export interface PretKratownicy {
  id: string;
  od: string;
  do: string;
  /** m. */
  dlugosc: number;
  /** kN, dodatnia = ściąg, ujemna = krzyżulec. Z kilku kombinacji największa co do wielkości. */
  N: number;
  /** Zbrojenie ściągu, cm², liczba prętów o średnicy z dokumentu i siła, kN, z której wyszły. `null`, gdy nic pręta nie rozciąga. */
  sciag: { As: number; prety: number; sila: number } | null;
  /** Naprężenie krzyżulca w węższym końcu, MPa. `null`, gdy żaden koniec nie leży przy podporze ani pod siłą: tam beton ma miejsce, żeby się rozłożyć. */
  krzyzulec: { /** kN, ściskanie dodatnie. */ sila: number; szerokosc: number; sigma: number; granica: number; wytezenie: number; /** Siła, która rozpycha go w poprzek, kN, 6.5.3(3). */ rozrywanie: number } | null;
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
  /** Czy każdy węzeł jest w równowadze z dokładnością do 1% obciążenia, w pierwszej kombinacji. */
  wRownowadze: boolean;
  /** Mnożniki pierwszej z pozostałych kombinacji, w której równowagi brakuje. `null` = stoi we wszystkich. */
  nieStoi: readonly number[] | null;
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

/** Przy mnożniku 1. */
function przylozone(o: ObciazenieTarczy, k: Krawedz, wezly: readonly WezelKratownicy[], nr: readonly number[]): Przylozona[] {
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
  return nr.map((wezel, j) => ({ wezel, x: sily[j]! * kx, y: sily[j]! * ky, a: suma === 0 ? 0 : Math.abs(sily[j]! / suma) * (dokad - od), krawedz: k }));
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

/** Wszystko, co nie zależy od kombinacji: geometria prętów i to, jak każdy przypadek przechodzi na węzły przy mnożniku 1. */
interface Szkielet {
  p: Tarcza;
  k: Kratownica;
  krawedzie: ReadonlyMap<string, Krawedz>;
  przypiete: (id: string) => number[];
  nrWezla: ReadonlyMap<string, number>;
  geometria: { a: number; b: number; l: number; c: number; s: number }[];
  /** Obciążenia na węzłach i ciężar ściany, po numerze przypadku. */
  sily: readonly (readonly Przylozona[])[];
  ciezar: readonly (readonly { wezel: number; y: number }[])[];
  /** Zdania o obciążeniach, których nikt nie przejmuje, po numerze przypadku. */
  braki: readonly (readonly string[])[];
}

function szkielet(p: Tarcza, k: Kratownica): Szkielet {
  const { wezly, prety } = k;
  const krawedzie = new Map(krawedzieKsztaltu(p).map((q) => [q.id, q]));
  const przypiete = (id: string) => wezly.flatMap((w, i) => (w.na?.includes(id) ? [i] : []));
  const braki: string[][] = p.przypadki.map(() => []);
  const sily = p.przypadki.map((v, i) => p.obciazenia.filter((o) => o.przypadek === v.id).flatMap((o) => {
    const nr = przypiete(o.id);
    if (nr.length > 0) return przylozone(o, krawedzie.get(o.krawedz)!, wezly, nr);
    braki[i]!.push(`Żaden węzeł nie przejmuje obciążenia ${o.nazwa ?? o.id}.`);
    return [];
  }));
  const zCiezarem = przypiete(CIEZAR);
  const ciezar = p.przypadki.map((v, i) => {
    if (!v.ciezarWlasny) return [];
    if (zCiezarem.length > 0) return ciezarNaWezly(p, wezly, zCiezarem);
    braki[i]!.push('Żaden węzeł nie przejmuje ciężaru ściany.');
    return [];
  });
  const nrWezla = new Map(wezly.map((w, i) => [w.id, i]));
  const geometria = prety.map((r) => {
    const [a, b] = [nrWezla.get(r.od)!, nrWezla.get(r.do)!];
    const [dx, dy] = [wezly[b]!.x - wezly[a]!.x, wezly[b]!.y - wezly[a]!.y];
    const l = Math.max(Math.hypot(dx, dy), 1e-6);
    return { a, b, l, c: dx / l, s: dy / l };
  });
  return { p, k, krawedzie, przypiete, nrWezla, geometria, sily, ciezar, braki };
}

/** Kratownica w jednej kombinacji. */
interface Stan {
  prety: PretKratownicy[];
  wezly: WezelPoliczony[];
  braki: string[];
  /** Węzły, w których brakuje siły, i węzły, w których krzyżulec biegnie prawie wzdłuż ściągu. */
  chwiejne: number[];
  plaskie: number[];
  /** Suma obciążeń na węzłach, kN. */
  calosc: number;
}

/** @param wPoprzek naprężenie w poprzek pręta w połowie jego długości, dodatnie = beton jest rozciągany */
function wKombinacji({ p, k: { wezly, prety }, krawedzie, przypiete, geometria, sily, ciezar, braki }: Szkielet, mnozniki: readonly number[], wPoprzek: (pret: number) => number): Stan {
  const n = wezly.length;

  // --- Obciążenia ---
  const F = new Float64Array(2 * n);
  const naWezlach: Przylozona[] = [];
  mnozniki.forEach((m, i) => {
    if (m === 0) return;
    for (const v of sily[i]!) naWezlach.push({ ...v, x: m * v.x, y: m * v.y });
    for (const v of ciezar[i]!) F[2 * v.wezel + 1]! += m * v.y;
  });
  for (const v of naWezlach) { F[2 * v.wezel]! += v.x; F[2 * v.wezel + 1]! += v.y; }
  const calosc = F.reduce((s, v) => s + Math.abs(v), 0);

  // --- Siły w prętach ---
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
    const wspolne = { id: r.id, od: r.od, do: r.do, dlugosc: g.l, N: sila, odchylenie: null };
    // Pręt, w którym nic nie płynie, wychodzi z rachunku z resztką siły dowolnego znaku.
    if (Math.abs(sila) <= NIEISTOTNA * calosc) return { ...wspolne, sciag: null, krzyzulec: null };
    if (sila > 0) {
      const As = (10 * sila) / w.fyd;
      return { ...wspolne, sciag: { As, prety: Math.ceil(As / ((Math.PI * p.zbrojenie.srednica ** 2) / 400) - 1e-9), sila }, krzyzulec: null };
    }
    let szerokosc = Infinity;
    let granicaWezla = Infinity;
    for (const i of [g.a, g.b]) {
      const v = policzone[i]!;
      const k = krawedzDocisku[i];
      if (!v.docisk || !k) continue;
      const wzdluz = (q: { c: number; s: number }) => Math.abs(q.c * (k.b.x - k.a.x) + q.s * (k.b.y - k.a.y)) / k.dlugosc;
      const naKrawedz = (q: { c: number; s: number }) => Math.sqrt(Math.max(0, 1 - wzdluz(q) ** 2));
      // Kilka krzyżulców dzieli się dociskiem w stosunku tego, co na niego przenoszą.
      const razem = przyWezle[i]!.reduce((s, q) => s + (N[q.r]! < 0 ? -N[q.r]! * naKrawedz(q) : 0), 0);
      const udzial = razem > 0 ? (-sila * naKrawedz(g)) / razem : 1;
      const a2 = udzial * v.docisk.a1 * naKrawedz(g) + v.docisk.u * wzdluz(g);
      const sigma = (-1000 * sila) / (a2 * p.grubosc);
      v.docisk.sigma = Math.max(v.docisk.sigma, sigma);
      v.docisk.wytezenie = v.docisk.sigma / v.docisk.granica;
      if (a2 < szerokosc) { szerokosc = a2; granicaWezla = v.docisk.granica; }
    }
    if (szerokosc === Infinity) return { ...wspolne, sciag: null, krzyzulec: null };
    const granica = Math.min(granicaWezla, wPoprzek(j) > 0 ? 0.6 * niPrim * w.fcd : w.fcd);
    const sigma = (-1000 * sila) / (szerokosc * p.grubosc);
    const rozrywanie = (Math.max(0, 1 - (0.7 * szerokosc) / (500 * g.l)) * -sila) / 4;
    return { ...wspolne, sciag: null, krzyzulec: { sila: -sila, szerokosc, sigma, granica, wytezenie: sigma / granica, rozrywanie } };
  });

  const brakuje = policzone.flatMap((v, i) => (Math.hypot(v.brakuje.x, v.brakuje.y) > NIEZROWNOWAZONA * calosc ? [i] : []));
  const plaskie = przyWezle.flatMap((lista, i) => (lista.some((k) => N[k.r]! < 0 && lista.some((t) => N[t.r]! > 0 && k.c * t.c + k.s * t.s > Math.cos((NAJPLASTSZY * Math.PI) / 180))) ? [i] : []));
  return { prety: wyniki, wezly: policzone, braki: braki.flatMap((b, i) => (mnozniki[i] === 0 ? [] : b)), chwiejne: brakuje, plaskie, calosc };
}

/** W każdym pręcie i węźle zostaje to, co najgorsze. */
function dolacz(naj: Stan, s: Stan): void {
  s.prety.forEach((r, i) => {
    const v = naj.prety[i]!;
    if (Math.abs(r.N) > Math.abs(v.N)) v.N = r.N;
    if (r.sciag && r.sciag.As > (v.sciag?.As ?? 0)) v.sciag = r.sciag;
    if (r.krzyzulec && r.krzyzulec.wytezenie > (v.krzyzulec?.wytezenie ?? 0)) v.krzyzulec = r.krzyzulec;
  });
  s.wezly.forEach((w, i) => {
    const v = naj.wezly[i]!;
    if (w.docisk && w.docisk.wytezenie > (v.docisk?.wytezenie ?? 0)) [v.docisk, v.rodzaj] = [w.docisk, w.rodzaj];
  });
  naj.plaskie = [...new Set([...naj.plaskie, ...s.plaskie])];
}

/** Naprężenie w poprzek każdego pręta w połowie jego długości. Poza betonem dodatnie, czyli niekorzystne. */
const wPoprzekPretow = (pole: PoleNaprezen, { k: { wezly }, geometria }: Szkielet): number[] => geometria.map(({ a, b, c, s }) => {
  const v = pole((wezly[a]!.x + wezly[b]!.x) / 2, (wezly[a]!.y + wezly[b]!.y) / 2);
  return v ? v[0] * s ** 2 + v[1] * c ** 2 - 2 * v[2] * c * s : 1;
});

/** Kratownica w jednej kombinacji. @param pole naprężenia w sprężystej ścianie w tej samej kombinacji. Mówią, czy beton w poprzek krzyżulca jest rozciągany, i jak daleko kratownica od nich odeszła */
export function policzKratownice(p: Tarcza, mnozniki: readonly number[], k: Kratownica, pole: PoleNaprezen | null = null): PoliczonaKratownica {
  const g = szkielet(p, k);
  const wPoprzek = pole && wPoprzekPretow(pole, g);
  return obwiednia(g, [mnozniki], pole, (j) => wPoprzek?.[j] ?? 1);
}

/**
 * Ta sama kratownica we wszystkich kombinacjach naraz.
 * @param kombinacje mnożniki przypadków, zwykle z `kombinacjeSgn`. Pierwsza jest tą, dla której kratownica powstała, więc jej brak równowagi jest błędem
 * @param pola naprężenia w sprężystej ścianie od każdego przypadku osobno, przy mnożniku 1
 */
export function policzKratowniceWKombinacjach(p: Tarcza, kombinacje: readonly (readonly number[])[], k: Kratownica, pola: readonly PoleNaprezen[] | null = null): PoliczonaKratownica {
  const g = szkielet(p, k);
  // Punkt szuka swojego trójkąta raz na przypadek, a nie raz na kombinację.
  const wPoprzek = pola?.map((f) => wPoprzekPretow(f, g));
  return obwiednia(g, kombinacje, pola && zlozone(pola, kombinacje[0]!), (j, mnozniki) => wPoprzek?.reduce((s, v, i) => s + mnozniki[i]! * v[j]!, 0) ?? 1);
}

/** Naprężenia w kombinacji z naprężeń od pojedynczych przypadków. */
const zlozone = (pola: readonly PoleNaprezen[], mnozniki: readonly number[]): PoleNaprezen => (x, y) => {
  const razem: [number, number, number] = [0, 0, 0];
  for (const [i, f] of pola.entries()) {
    if (mnozniki[i] === 0) continue;
    const s = f(x, y);
    if (!s) return null;
    for (let q = 0; q < 3; q++) razem[q]! += mnozniki[i]! * s[q]!;
  }
  return razem;
};

function obwiednia(g: Szkielet, kombinacje: readonly (readonly number[])[], pole: PoleNaprezen | null, wPoprzek: (pret: number, mnozniki: readonly number[]) => number): PoliczonaKratownica {
  const { p, k: { wezly } } = g;
  const licz = (mnozniki: readonly number[]) => wKombinacji(g, mnozniki, (j) => wPoprzek(j, mnozniki));
  const stan = licz(kombinacje[0]!);
  const wRownowadze = stan.braki.length === 0 && stan.chwiejne.length === 0;
  stan.prety.forEach((r, j) => { const { a, b } = g.geometria[j]!; r.odchylenie = odchylenie(pole, wezly[a]!, wezly[b]!, r.N); });
  let nieStoi: readonly number[] | null = null;
  if (wRownowadze) for (const m of kombinacje.slice(1)) {
    const s = licz(m);
    if (s.braki.length === 0 && s.chwiejne.length === 0) dolacz(stan, s);
    else nieStoi ??= m;
  }

  // --- Co jest nie tak ---
  const uwagi: Uwaga[] = stan.braki.map((tresc) => ({ poziom: 'blad', pole: 'kratownica', tresc }));
  const pl = (v: number) => plWspolne(Math.abs(v));
  for (const i of stan.chwiejne) {
    const v = stan.wezly[i]!.brakuje;
    const prog = (NIEZROWNOWAZONA * stan.calosc) / 2;
    const [poziomo, pionowo] = [Math.abs(v.x) > prog, Math.abs(v.y) > prog];
    const czego = [...(poziomo ? [`${pl(v.x)} kN w ${v.x > 0 ? 'prawo' : 'lewo'}`] : []), ...(pionowo ? [`${pl(v.y)} kN w ${v.y > 0 ? 'górę' : 'dół'}`] : [])].join(' i ');
    uwagi.push({ poziom: 'blad', pole: `kratownica.wezly.${i}`, tresc: `Węzeł ${wezly[i]!.id} nie jest w równowadze, brakuje ${czego}. Przesuń go albo dodaj pręt.` });
  }
  g.geometria.forEach(({ a, b }, j) => {
    if (!wScianie(p, [...g.krawedzie.values()], wezly[a]!, wezly[b]!)) uwagi.push({ poziom: 'blad', pole: `kratownica.prety.${j}`, tresc: `Pręt między ${wezly[a]!.id} i ${wezly[b]!.id} wychodzi z betonu.` });
  });
  for (const i of stan.plaskie) uwagi.push({ poziom: 'ostrzezenie', pole: `kratownica.wezly.${i}`, tresc: `W węźle ${wezly[i]!.id} krzyżulec biegnie prawie wzdłuż ściągu. Kąt powinien mieć co najmniej ${NAJPLASTSZY}°.` });
  stan.wezly.forEach((v, i) => { if (v.docisk && v.docisk.wytezenie > 1) uwagi.push({ poziom: 'blad', pole: `kratownica.wezly.${i}`, tresc: `W węźle ${v.id} beton się miażdży, wykorzystane ${Math.round(100 * v.docisk.wytezenie)}%. Poszerz podparcie albo pogrub ścianę.` }); });
  return {
    prety: stan.prety, wezly: stan.wezly, wRownowadze, nieStoi, uwagi, kroki: krokiKratownicy(p, stan.prety, stan.wezly),
    masaSciagow: stan.prety.reduce((s, r) => s + (r.sciag ? r.sciag.As * r.dlugosc * 0.785 : 0), 0),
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

const tex = (v: number, miejsca = 0): string => texWspolny(v, miejsca);

/** Trzy sprawdzenia, które decydują: najmocniejszy ściąg, najbardziej wytężony węzeł i najbardziej wytężony krzyżulec. */
function krokiKratownicy(p: Tarcza, prety: readonly PretKratownicy[], wezly: readonly WezelPoliczony[]): Krok[] {
  const { fcd, fyd, beton: { fck } } = wytrzymalosci(p);
  const kroki: KrokRachunku[] = [];
  const sciag = prety.reduce<PretKratownicy | null>((naj, r) => (r.sciag && r.sciag.As > (naj?.sciag?.As ?? 0) ? r : naj), null);
  if (sciag?.sciag) kroki.push({
    symbol: 'A_s', nazwa: `Ściąg ${sciag.od}–${sciag.do}`, opis: 'Całą siłę ściągu przejmują pręty. Muszą być zakotwione w węzłach na obu końcach.', punkt: '6.5.3(1)', jednostka: 'mm²',
    wzor: String.raw`A_s = \frac{F_{td}}{f_{yd}}`, podstawienie: String.raw`\frac{${tex(sciag.sciag.sila)} \cdot 10^3}{${tex(fyd)}}`, wynik: 100 * sciag.sciag.As,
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
    wzor: String.raw`\sigma_c = \frac{F_{cd}}{a_2 \cdot t}`, podstawienie: String.raw`\frac{${tex(krzyzulec.krzyzulec.sila)} \cdot 10^3}{${tex(krzyzulec.krzyzulec.szerokosc)} \cdot ${tex(p.grubosc)}}`, wynik: krzyzulec.krzyzulec.sigma,
  });
  return wgNormy('EC2-1-1:2008', kroki);
}
