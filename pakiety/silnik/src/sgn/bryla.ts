/**
 * Bryła nośności przekroju: wszystkie trójki (siła podłużna, moment w pionie, moment w bok), które przekrój przenosi, 6.1.
 *
 * Bryła zawiera zero, więc wytężenie to liczba, przez którą trzeba podzielić obciążenie, żeby trafiło na jej powierzchnię. Siła i momenty
 * rosną wtedy razem, a odwrotność wytężenia jest wprost mnożnikiem obciążeń. Bez siły podłużnej z bryły zostaje jedna krzywa na płaszczyźnie.
 *
 * Krzywe liczymy przy kilku siłach podłużnych i łączymy sąsiednie ścianami. Punkty policzone leżą na powierzchni, a ściany między nimi
 * w środku, więc wynik jest po bezpiecznej stronie. Każda ściana to warunek liniowy, a zbiór kombinacji obciążeń jest wypukły, więc
 * najgorszy układ dla siły i obu momentów naraz wychodzi z największych momentów w kilkudziesięciu kierunkach. Tutaj kN i kNm.
 */
import { graniceOsiowe, punktGraniczny, type MaterialyGraniczne, type PrzekrojUkosny } from '../przekroj/ukosnie.ts';
import type { Tablica } from '../wyniki.ts';

/**
 * Kierunki momentu, w których znamy największy moment z obwiedni, równo dookoła. Między nimi bierzemy sumę dwóch sąsiednich, co może tylko
 * zawyżyć wytężenie, najwyżej o 0,9%, i tylko wtedy, gdy o sąsiednich kierunkach decydują różne układy obciążeń.
 */
export const KIERUNKI = 24;
const KROK = (2 * Math.PI) / KIERUNKI;

/** Krzywa nośności przy jednej sile podłużnej: punkty (M, M_bok) po kolei dookoła, kNm. */
export interface Krzywa {
  N: number;
  punkty: (readonly [number, number])[];
}

/** Siły podłużne, przy których liczymy krzywe, kN, zawsze z zerem. `zSila` = belka ma siłę podłużną, więc z krzywych powstaje bryła. */
export interface PoziomySily {
  N: readonly number[];
  zSila: boolean;
}

/** Poziomy ściskania jako części f_cd·A_c: największy moment wypada koło 0,4, a dalej krzywa opada łukiem aż do czystego ściskania. */
const SCISKANIE = [0.12, 0.35, 0.65] as const;

/** @param N najmniejsza i największa siła podłużna na belce, kN */
export function poziomySily(N: { min: number; max: number } | null, A: number, fcd: number): PoziomySily {
  if (!N) return { N: [0], zSila: false };
  const pelna = (fcd * A) / 1e3;
  const poziomy = [0];
  // Obciążenie rośnie razem z siłą, więc ważna jest okolica siły, która działa, i to, co powyżej niej.
  if (N.min < 0) {
    // Siła większa, niż przenosi sam beton, też dostaje krzywą, bo resztę biorą pręty. Czy przekrój ją przeniesie, sprawdza `krzywaNosnosci`.
    const dzialajace = [N.min, 2 * N.min];
    poziomy.push(...dzialajace, ...SCISKANIE.map((n) => -n * pelna).filter((v) => dzialajace.every((w) => Math.abs(v - w) > 0.04 * pelna)));
  }
  if (N.max > 0) poziomy.push(N.max, 2 * N.max);
  return { N: [...new Set(poziomy)].sort((x, y) => x - y), zSila: N.min < 0 || N.max > 0 };
}

const symetryczny = ({ prety, D }: PrzekrojUkosny): boolean => D === 0
  && prety.every((p) => prety.some((q) => q.y === p.y && Math.abs(q.z + p.z) < 1e-9 && q.As === p.As && q.trzymany === p.trzymany));

/** Co tyle liczymy krzywą na początku. Potem zagęszczamy ją tam, gdzie łuk odstaje od cięciwy bardziej niż o `STRZALKA`, najwyżej `POZIOMY` razy. */
const POCZATEK = Math.PI / 6;
const STRZALKA = { bezSily: 0.008, zSila: 0.015 } as const;
const POZIOMY = 4;

/** Krzywa przy sile `N`, kN. null = takiej siły przekrój sam nie przeniesie. */
export function krzywaNosnosci(p: PrzekrojUkosny, m: MaterialyGraniczne, N: number, trzymana: boolean): Krzywa | null {
  const { rozciaganie, sciskanie } = graniceOsiowe(p, m);
  const sila = N * 1e3;
  if (!(sila < rozciaganie.N * (1 - 1e-9) && sila > sciskanie.N * (1 - 1e-9))) return null;
  let t = 0.3;
  const punkt = (kat: number) => {
    const q = punktGraniczny(p, m, sila, kat, t);
    t = q.t;
    return { kat, M: q.M / 1e6, Mbok: q.Mbok / 1e6 };
  };
  if (trzymana) return { N, punkty: [punkt(0), punkt(Math.PI)].map(({ M }) => [M, 0]) };

  type P = ReturnType<typeof punkt>;
  const lista: P[] = [];
  const zagesc = (a: P, b: P, poziom: number): void => {
    const s = punkt((a.kat + b.kat) / 2);
    const cieciwa = Math.hypot(b.M - a.M, b.Mbok - a.Mbok);
    // Odległość od cięciwy i odległość cięciwy od zera, obie razy długość cięciwy.
    const strzalka = Math.abs((b.M - a.M) * (s.Mbok - a.Mbok) - (b.Mbok - a.Mbok) * (s.M - a.M));
    const odZera = Math.abs(a.M * b.Mbok - b.M * a.Mbok);
    const dalej = poziom < POZIOMY && cieciwa > 0 && strzalka > (N === 0 ? STRZALKA.bezSily : STRZALKA.zSila) * odZera;
    if (dalej) zagesc(a, s, poziom + 1);
    lista.push(s);
    if (dalej) zagesc(s, b, poziom + 1);
  };
  // Przekrój symetryczny ma krzywą symetryczną, więc wystarczy policzyć jej połowę.
  const polowa = symetryczny(p);
  const ile = Math.round((polowa ? Math.PI : 2 * Math.PI) / POCZATEK);
  let poprzedni = punkt(0);
  lista.push(poprzedni);
  for (let i = 1; i <= ile; i++) {
    const nastepny = punkt(i * POCZATEK);
    zagesc(poprzedni, nastepny, 1);
    if (i < ile || polowa) lista.push(nastepny);
    poprzedni = nastepny;
  }
  const punkty = lista.map(({ M, Mbok }): [number, number] => [M, Mbok]);
  return { N, punkty: polowa ? [...punkty, ...punkty.slice(1, -1).reverse().map(([M, B]): [number, number] => [M, -B])] : punkty };
}

/**
 * Ściany bryły, każda jako warunek a·N + b·M + c·M_bok ≤ 1. Kierunek momentu (b, c) jest od razu rozłożony na dwa sąsiednie z tablicy
 * `KIERUNKI`, bo w nich znamy największe momenty.
 */
export interface Sciany {
  a: Float64Array;
  b: Float64Array;
  c: Float64Array;
  kierunek: Uint8Array;
  /** Udział kierunku `kierunek` i następnego. */
  u: Float64Array;
  v: Float64Array;
}

/** Część bryły między dwiema krzywymi. `koniec` to siła podłużna na krzywej dalszej od zera, a przy jednej krzywej 0. */
interface Warstwa {
  koniec: number;
  sciany: Sciany;
}

export interface Bryla {
  /** Od zera w stronę ściskania i w stronę rozciągania. Bez siły podłużnej obie listy mają tę samą jedną warstwę. */
  sciskanie: Warstwa[];
  rozciaganie: Warstwa[];
  krzywe: Krzywa[];
}

/** @param trzymana strop trzyma belkę z boku, więc oś obojętna jest pozioma i moment w bok przejmuje strop */
export function brylaNosnosci(p: PrzekrojUkosny, m: MaterialyGraniczne, sily: PoziomySily, trzymana: boolean): Bryla {
  const krzywe = sily.N.flatMap((N) => krzywaNosnosci(p, m, N, trzymana) ?? []);
  const poziomy = krzywe.map((k) => ({ N: k.N, ...obwod(k.punkty, trzymana) }));
  const zero = poziomy.find((q) => q.N === 0) ?? { N: 0, wierzcholki: [[0, 0] as const], normalne: [[1, 0], [-1, 0], [0, 1], [0, -1]] };
  if (!sily.zSila) {
    const warstwy = [{ koniec: 0, sciany: miedzy(zero, zero) }];
    return { sciskanie: warstwy, rozciaganie: warstwy, krzywe };
  }
  const { rozciaganie, sciskanie } = graniceOsiowe(p, m);
  const strona = (znak: 1 | -1, skraj: typeof rozciaganie): Warstwa[] => {
    // Na końcu krzywa zwija się do punktu: czystego rozciągania albo czystego ściskania.
    const koniec: Poziom = { N: skraj.N / 1e3, wierzcholki: [[skraj.M / 1e6, trzymana ? 0 : skraj.Mbok / 1e6]], normalne: [] };
    const kolejne = [zero, ...poziomy.filter((q) => q.N * znak > 0).sort((x, y) => (x.N - y.N) * znak), koniec];
    return kolejne.slice(1).map((dalszy, i) => ({ koniec: dalszy.N, sciany: miedzy(kolejne[i]!, dalszy) }));
  };
  return { sciskanie: strona(-1, sciskanie), rozciaganie: strona(1, rozciaganie), krzywe };
}

/** Wypukły wielokąt momentów przy jednej sile podłużnej. */
interface Poziom {
  N: number;
  wierzcholki: readonly (readonly [number, number])[];
  /** Kierunki prostopadłe do boków, na zewnątrz, jednostkowe. */
  normalne: readonly (readonly [number, number])[];
}

function obwod(punkty: readonly (readonly [number, number])[], trzymana: boolean): Omit<Poziom, 'N'> {
  if (trzymana) return { wierzcholki: punkty, normalne: [[1, 0], [-1, 0]] };
  const p = [...punkty].sort((q, r) => q[0] - r[0] || q[1] - r[1]);
  const polowa = (lista: typeof p) => {
    const wynik: typeof p = [];
    for (const q of lista) {
      for (;;) {
        const [s, r] = [wynik.at(-2), wynik.at(-1)];
        if (!s || !r || (r[0] - s[0]) * (q[1] - s[1]) - (r[1] - s[1]) * (q[0] - s[0]) > 0) break;
        wynik.pop();
      }
      wynik.push(q);
    }
    wynik.pop();
    return wynik;
  };
  const wierzcholki = [...polowa(p), ...polowa(p.reverse())];
  const normalne = wierzcholki.flatMap(([x1, y1], i): [number, number][] => {
    const [x2, y2] = wierzcholki[(i + 1) % wierzcholki.length]!;
    const dlugosc = Math.hypot(x2 - x1, y2 - y1);
    return dlugosc > 0 ? [[(y2 - y1) / dlugosc, (x1 - x2) / dlugosc]] : [];
  });
  return { wierzcholki, normalne };
}

/** Jak daleko wielokąt sięga w danym kierunku. */
const zasieg = ({ wierzcholki }: Poziom, [x, y]: readonly [number, number]): number => {
  let naj = -Infinity;
  for (const [M, B] of wierzcholki) naj = Math.max(naj, x * M + y * B);
  return naj;
};

/**
 * Ściany między dwiema krzywymi: każda przechodzi przez bok jednej i najdalszy w tym kierunku wierzchołek drugiej.
 * Warunek to n·M ≤ d(N), gdzie d zmienia się liniowo od jednej krzywej do drugiej. Dzielimy go przez wartość przy zerowej sile.
 */
function miedzy(blizszy: Poziom, dalszy: Poziom): Sciany {
  const kierunki = blizszy === dalszy ? blizszy.normalne : [...blizszy.normalne, ...dalszy.normalne];
  const n = kierunki.length;
  const s: Sciany = { a: new Float64Array(n), b: new Float64Array(n), c: new Float64Array(n), kierunek: new Uint8Array(n), u: new Float64Array(n), v: new Float64Array(n) };
  const rozmiar = blizszy.wierzcholki.reduce((m, [M, B]) => Math.max(m, Math.abs(M), Math.abs(B)), 1e-6);
  kierunki.forEach((kier, i) => {
    const d1 = zasieg(blizszy, kier);
    const nachylenie = blizszy === dalszy ? 0 : (zasieg(dalszy, kier) - d1) / (dalszy.N - blizszy.N);
    // Zero leży na powierzchni, gdy po którejś stronie nie ma prętów. Wtedy ta strona nie przenosi nic.
    const przyZerze = Math.max(d1 - blizszy.N * nachylenie, 1e-12 * rozmiar);
    const kat = (Math.atan2(kier[1], kier[0]) + 2 * Math.PI) % (2 * Math.PI);
    const k = Math.min(KIERUNKI - 1, Math.floor(kat / KROK + 1e-9));
    const reszta = Math.max(0, kat - k * KROK);
    [s.a[i], s.b[i], s.c[i], s.kierunek[i]] = [-nachylenie / przyZerze, kier[0] / przyZerze, kier[1] / przyZerze, k];
    s.u[i] = Math.sin(KROK - reszta) / Math.sin(KROK) / przyZerze;
    s.v[i] = Math.sin(reszta) / Math.sin(KROK) / przyZerze;
  });
  return s;
}

/** Wytężenie powyżej tej liczby znaczy, że przekrój w tym kierunku nie przenosi nic. */
const BEZ_NOSNOSCI = 1e7;

/** Przechodzi warstwy od zera na zewnątrz i zatrzymuje się w tej, w której obciążenie podzielone przez wytężenie trafia na ścianę. */
function wzdluzPromienia(warstwy: readonly Warstwa[], N: number, wWarstwie: (s: Sciany) => number): number {
  let u = 0;
  for (const { koniec, sciany } of warstwy) {
    u = Math.max(0, wWarstwie(sciany));
    if (Math.abs(N) <= Math.abs(koniec) * u * (1 + 1e-12)) break;
  }
  return u > BEZ_NOSNOSCI ? Infinity : u;
}

const strona = (b: Bryla, N: number): readonly Warstwa[] => (N < 0 ? b.sciskanie : b.rozciaganie);

/** Wytężenie przy jednej, konkretnej trójce sił, kN i kNm. */
export function wytezeniePunktu(bryla: Bryla, N: number, M: number, Mbok: number): number {
  return wzdluzPromienia(strona(bryla, N), N, ({ a, b, c }) => {
    let naj = -Infinity;
    for (let i = 0; i < a.length; i++) naj = Math.max(naj, a[i]! * N + b[i]! * M + c[i]! * Mbok);
    return naj;
  });
}

/**
 * Największe wytężenie w jednej stacji po wszystkich układach obciążeń.
 * @param N najmniejsza i największa siła w tej stacji. Wystarczą obie skrajne, bo przy pośredniej przekrój przenosi co najmniej tyle samo.
 * @param momenty największy moment w każdym z kierunków, po `KIERUNKI` tablic
 */
export function wytezenieObwiedni(bryla: Bryla, N: readonly [number, number], momenty: readonly Tablica[], stacja: number): number {
  let najgorsze = 0;
  for (const sila of N[0] === N[1] ? [N[0]] : N) {
    najgorsze = Math.max(najgorsze, wzdluzPromienia(strona(bryla, sila), sila, ({ a, kierunek, u, v }) => {
      let naj = -Infinity;
      for (let i = 0; i < a.length; i++) {
        const k = kierunek[i]!;
        const suma = a[i]! * sila + u[i]! * momenty[k]![stacja]! + v[i]! * momenty[k + 1 === KIERUNKI ? 0 : k + 1]![stacja]!;
        if (suma > naj) naj = suma;
      }
      return naj;
    }));
  }
  return najgorsze;
}

/**
 * Nośność na moment w pionie przy danej sile podłużnej i bez momentu w bok, kNm.
 * @param znak 1 = rozciągany dół, -1 = góra
 */
export function nosnoscWPionie(bryla: Bryla, N: number, znak: 1 | -1): number {
  const warstwy = strona(bryla, N);
  const { a, b } = (warstwy.find((w) => Math.abs(N) <= Math.abs(w.koniec)) ?? warstwy.at(-1)!).sciany;
  let M = Infinity;
  for (let i = 0; i < a.length; i++) {
    const naMoment = znak * b[i]!;
    if (naMoment > 1e-12) M = Math.min(M, (1 - a[i]! * N) / naMoment);
  }
  return Math.max(0, M);
}
