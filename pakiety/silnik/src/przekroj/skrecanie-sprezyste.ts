/**
 * Naprężenia styczne od skręcania, zanim beton pęknie: skręcanie swobodne de Saint-Venanta dowolnego przekroju, także z otworem.
 *
 * Rura z 6.3 normy opisuje przekrój po zarysowaniu i podaje średnią z grubości ścianki. W całym betonie naprężenie rośnie od zera
 * w środku do największego w połowie dłuższego boku. Daje je funkcja Prandtla φ: ∇²φ = -2, zero na obrysie i stała wartość na brzegu otworu.
 * Liczymy ją elementami skończonymi drugiego stopnia, których boki leżą dokładnie na krawędziach betonu, także pochyłych.
 */
import { naNiepustej, ostatni } from '../krotki.ts';
import type { Geometria, Punkt } from './geometria.ts';

export interface SkrecanieSprezyste {
  /** Moment bezwładności na skręcanie, mm⁴. */
  J: number;
  /**
   * Naprężenie od momentu 1 Nmm, 1/mm³, na ściance zwróconej ku rosnącemu x: składowa w górę i ku dodatniemu z.
   * Dodatni moment opuszcza stronę dodatnich z, tak jak dodatni kąt w `PolaStanu`. Poza betonem zero.
   */
  tau(p: Punkt): Punkt;
}

/** Najmniej elementów na odcinku między krawędziami, więc także w grubości ścianki, i tyle, ile wypada na dłuższy bok całego przekroju. */
const NA_ODCINKU = 8;
const NA_BOKU = 20;
const DOKLADNOSC = 1e-10;
const GAUSS = [[0.5 - Math.sqrt(0.15), 5 / 18], [0.5, 8 / 18], [0.5 + Math.sqrt(0.15), 5 / 18]] as const;
/** Funkcje kształtu na [0, 1] z węzłami na końcach i w środku oraz ich pochodne. */
const ksztalt = (s: number) => [(1 - 2 * s) * (1 - s), 4 * s * (1 - s), s * (2 * s - 1)] as const;
const pochodna = (s: number) => [4 * s - 3, 4 - 8 * s, 4 * s - 1] as const;
/** Na obu końcach daje dokładnie `a` i `b`, więc wspólny węzeł dwóch pasów ma te same współrzędne co do bitu. */
const miedzy = (a: number, b: number, t: number): number => a * (1 - t) + b * t;

/**
 * Pas betonu między dwiema równoległymi ściankami siatki, `q0` i `q1`. Liczby w `dol` i `gora` to położenia węzłów na nich.
 * Przekrój bez półek to jeden pas od spodu do góry. Przekrój z półkami dzielimy na pasy pionowe: środnik na całą wysokość i wystające
 * części półek. Stykają się tylko pionowym bokiem, więc skos nie rozciąga siatki.
 */
interface Pas {
  q0: number;
  q1: number;
  dol: number[];
  gora: number[];
}

interface Element {
  q0: number;
  q1: number;
  dol: readonly [number, number];
  gora: readonly [number, number];
  wezly: number[];
}

/**
 * Podział boku na części zależy tylko od jego końców, więc sąsiednie pasy dzielą wspólny bok tak samo i węzły się schodzą.
 * Przy końcach jest gęstszy, bo w narożu wklęsłym naprężenie rośnie najszybciej.
 */
function podziel(granice: readonly number[], krok: number): number[] {
  const g = [...new Set(granice)].sort((a, b) => a - b);
  return g.flatMap((v, i) => {
    if (i === 0) return [v];
    const od = g[i - 1]!;
    const n = Math.max(NA_ODCINKU, Math.ceil((v - od) / krok - 1e-9));
    return Array.from({ length: n }, (_, j) => (j === n - 1 ? v : od + ((v - od) * (1 - Math.cos((Math.PI * (j + 1)) / n))) / 2));
  });
}

function pasy({ kawalki, h, srodniki, polki }: Geometria, krok: number): Pas[] {
  if (polki.length === 0) {
    const [{ dol, gora }] = kawalki;
    const udzialy = podziel([0, 1], krok / Math.max(dol.do - dol.od, gora.do - gora.od));
    return [{ q0: 0, q1: h, dol: udzialy.map((t) => miedzy(dol.od, dol.do, t)), gora: udzialy.map((t) => miedzy(gora.od, gora.do, t)) }];
  }
  const wysokosci = podziel([0, h, ...polki.flatMap((p) => [p.y0, p.y1])], krok);
  const boki = naNiepustej(srodniki, (s) => ({ od: s.z - s.b / 2, do: s.z + s.b / 2 }));
  const [lewy, drugi] = boki;

  return [
    ...boki.map(({ od, do: dokad }): Pas => ({ q0: od, q1: dokad, dol: wysokosci, gora: wysokosci })),
    ...polki.flatMap(({ strona, y0, y1, grubosc }): Pas[] => {
      const zasieg = strona === 'dol' ? kawalki[0].dol : ostatni(kawalki).gora;
      const przyScianie = podziel([y0, y1], krok);
      const naKoncu = strona === 'dol' ? { od: 0, do: grubosc } : { od: h - grubosc, do: h };
      const cienko = przyScianie.map((y) => miedzy(naKoncu.od, naKoncu.do, (y - y0) / (y1 - y0)));
      return [
        { q0: zasieg.od, q1: lewy.od, dol: cienko, gora: przyScianie },
        { q0: ostatni(boki).do, q1: zasieg.do, dol: przyScianie, gora: cienko },
        ...(drugi ? [{ q0: lewy.do, q1: drugi.od, dol: przyScianie, gora: przyScianie }] : []),
      ].filter((p) => p.q1 > p.q0);
    }),
  ];
}

const zapamietane = new WeakMap<Geometria, SkrecanieSprezyste>();

/** Liczy się kilkanaście milisekund, a zależy tylko od kształtu, więc wynik zostaje przy geometrii. */
export function skrecanieSprezyste(g: Geometria): SkrecanieSprezyste {
  let wynik = zapamietane.get(g);
  if (!wynik) zapamietane.set(g, (wynik = policz(g)));
  return wynik;
}

function policz(g: Geometria): SkrecanieSprezyste {
  const { otwor, h, szerokoscCalkowita: { od, do: dokad }, polki } = g;
  const krok = Math.max(h, dokad - od) / NA_BOKU;
  /** W przekroju bez półek pasy idą w górę, a w pozostałych w poprzek. Współrzędna wzdłuż ścianki siatki jest zawsze drugą. */
  const wGore = polki.length === 0;
  const naPrzekroju = (q: number, p: number): Punkt => (wGore ? { y: q, z: p } : { y: p, z: q });

  const numery = new Map<string, number>();
  const polozenia: Punkt[] = [];
  const wezel = (q: number, p: number): number => {
    const klucz = `${q}/${p}`;
    let nr = numery.get(klucz);
    if (nr === undefined) {
      numery.set(klucz, (nr = polozenia.length));
      polozenia.push(naPrzekroju(q, p));
    }
    return nr;
  };
  const elementy = pasy(g, krok).flatMap((pas) => {
    const qs = podziel([pas.q0, pas.q1], krok);
    const linie = qs.map((q) => pas.dol.map((v, i) => miedzy(v, pas.gora[i]!, (q - pas.q0) / (pas.q1 - pas.q0))));
    return qs.slice(1).flatMap((q1, i): Element[] => {
      const [q0, a, b] = [qs[i]!, linie[i]!, linie[i + 1]!];
      return a.slice(1).map((_, j) => {
        const boki = { dol: [a[j]!, a[j + 1]!], gora: [b[j]!, b[j + 1]!] } as const;
        const wezly = [0, 0.5, 1].flatMap((s) => [0, 0.5, 1].map((t) => wezel(
          miedzy(q0, q1, s), miedzy(miedzy(boki.dol[0], boki.gora[0], s), miedzy(boki.dol[1], boki.gora[1], s), t),
        )));
        return { q0, q1, ...boki, wezly };
      });
    });
  });

  // Bok, który należy do jednego elementu, leży na brzegu. Brzeg otworu to jedna wspólna niewiadoma, a na obrysie φ = 0.
  const boki = new Map<number, number>();
  for (const { wezly: w } of elementy) for (const srodek of [w[1]!, w[3]!, w[5]!, w[7]!]) boki.set(srodek, (boki.get(srodek) ?? 0) + 1);
  const naBrzegu = new Set(elementy.flatMap(({ wezly: w }) => ([[0, 1, 2], [0, 3, 6], [2, 5, 8], [6, 7, 8]] as const)
    .filter(([, s]) => boki.get(w[s]!) === 1).flatMap((bok) => bok.map((i) => w[i]!))));
  const wOtworze = ({ y, z }: Punkt): boolean => otwor !== null
    && y >= Math.min(...otwor.map((q) => q.y)) - 1e-3 && y <= Math.max(...otwor.map((q) => q.y)) + 1e-3
    && z >= Math.min(...otwor.map((q) => q.z)) - 1e-3 && z <= Math.max(...otwor.map((q) => q.z)) + 1e-3;
  let ile = 1;
  /** Numer niewiadomej węzła: 0 = brzeg otworu, -1 = obrys. */
  const niewiadoma = Int32Array.from(polozenia, (p, i) => (naBrzegu.has(i) ? (wOtworze(p) ? 0 : -1) : ile++));

  const prawa = new Float64Array(ile);
  prawa[0] = otwor ? 2 * (Math.max(...otwor.map((q) => q.y)) - Math.min(...otwor.map((q) => q.y))) * (Math.max(...otwor.map((q) => q.z)) - Math.min(...otwor.map((q) => q.z))) : 0;
  const przekatna = new Float64Array(ile);
  const macierze = elementy.map((e) => {
    const K = new Float64Array(81);
    for (const [s, ws] of GAUSS) for (const [t, wt] of GAUSS) {
      const { N, poQ, poP, pole } = wPunkcie(e, s, t);
      const w = ws * wt * pole;
      for (let i = 0; i < 9; i++) {
        const ni = niewiadoma[e.wezly[i]!]!;
        if (ni >= 0) prawa[ni]! += 2 * w * N[i]!;
        for (let j = 0; j < 9; j++) K[9 * i + j]! += w * (poQ[i]! * poQ[j]! + poP[i]! * poP[j]!);
      }
    }
    const n = e.wezly.map((v) => niewiadoma[v]!);
    for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) if (n[i]! >= 0 && n[i] === n[j]) przekatna[n[i]!]! += K[9 * i + j]!;
    return { K, n };
  });
  if (!otwor) przekatna[0] = 1;

  const phi = gradientySprzezone(prawa, przekatna, (v, cel) => {
    cel.fill(0);
    if (!otwor) cel[0] = v[0]!;
    for (const { K, n } of macierze) for (let i = 0; i < 9; i++) {
      if (n[i]! < 0) continue;
      let suma = 0;
      for (let j = 0; j < 9; j++) if (n[j]! >= 0) suma += K[9 * i + j]! * v[n[j]!]!;
      cel[n[i]!]! += suma;
    }
  });
  // J = 2·∫φ dA razem z otworem, a prawa strona układu to właśnie 2·∫N dA.
  const J = phi.reduce((s, v, i) => s + v * prawa[i]!, 0);

  // Pochodne φ skaczą między elementami, więc w każdym węźle bierzemy ich średnią. Pole jest wtedy ciągłe i dokładniejsze.
  const [poQ, poP, sasiedzi] = [new Float64Array(polozenia.length), new Float64Array(polozenia.length), new Float64Array(polozenia.length)];
  for (const e of elementy) e.wezly.forEach((w, k) => {
    const wzorcowe = wPunkcie(e, Math.floor(k / 3) / 2, (k % 3) / 2);
    sasiedzi[w]!++;
    e.wezly.forEach((v, i) => {
      const n = niewiadoma[v]!;
      if (n < 0) return;
      poQ[w]! += wzorcowe.poQ[i]! * phi[n]!;
      poP[w]! += wzorcowe.poP[i]! * phi[n]!;
    });
  });

  return {
    J,
    tau({ y, z }) {
      const [q, p] = wGore ? [y, z] : [z, y];
      for (const e of elementy) {
        if (q < e.q0 - 1e-6 || q > e.q1 + 1e-6) continue;
        const s = (q - e.q0) / (e.q1 - e.q0);
        const [od, dokad] = [miedzy(e.dol[0], e.gora[0], s), miedzy(e.dol[1], e.gora[1], s)];
        if (p < od - 1e-6 || p > dokad + 1e-6) continue;
        const { N } = wPunkcie(e, s, (p - od) / (dokad - od));
        const wMiejscu = (t: Float64Array) => e.wezly.reduce((suma, v, i) => suma + (N[i]! * t[v]!) / sasiedzi[v]!, 0);
        const [gq, gp] = [wMiejscu(poQ), wMiejscu(poP)];
        const [poY, poZ] = wGore ? [gq, gp] : [gp, gq];
        return { y: poZ / J, z: -poY / J };
      }
      return { y: 0, z: 0 };
    },
  };
}

/** Funkcje kształtu elementu, ich pochodne w poprzek i wzdłuż ścianek siatki oraz pole na jednostkę kwadratu wzorcowego. */
function wPunkcie({ q0, q1, dol, gora }: Element, s: number, t: number) {
  const dq = q1 - q0;
  const dlugosc = miedzy(dol[1] - dol[0], gora[1] - gora[0], s);
  const pochylenie = miedzy(gora[0] - dol[0], gora[1] - dol[1], t);
  const [Ns, Nt, ds, dt] = [ksztalt(s), ksztalt(t), pochodna(s), pochodna(t)];
  const [N, poQ, poP] = [new Float64Array(9), new Float64Array(9), new Float64Array(9)];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    const k = 3 * i + j;
    N[k] = Ns[i]! * Nt[j]!;
    poP[k] = (Ns[i]! * dt[j]!) / dlugosc;
    poQ[k] = (ds[i]! * Nt[j]! - poP[k] * pochylenie) / dq;
  }
  return { N, poQ, poP, pole: dq * dlugosc };
}

/** Rozwiązuje układ z macierzą symetryczną i dodatnio określoną, podaną jako mnożenie przez wektor. */
function gradientySprzezone(b: Float64Array, przekatna: Float64Array, mnoz: (v: Float64Array, cel: Float64Array) => void): Float64Array {
  const iloczyn = (u: Float64Array, v: Float64Array) => u.reduce((s, x, i) => s + x * v[i]!, 0);
  const x = new Float64Array(b.length);
  const r = b.slice();
  const p = r.map((v, i) => v / przekatna[i]!);
  const Ap = new Float64Array(b.length);
  let rz = iloczyn(r, p);
  const koniec = rz * DOKLADNOSC ** 2;
  for (let krok = 0; krok < 10 * b.length && rz > koniec; krok++) {
    mnoz(p, Ap);
    const a = rz / iloczyn(p, Ap);
    let nowe = 0;
    for (let i = 0; i < x.length; i++) {
      x[i]! += a * p[i]!;
      r[i]! -= a * Ap[i]!;
      nowe += (r[i]! * r[i]!) / przekatna[i]!;
    }
    for (let i = 0; i < x.length; i++) p[i] = r[i]! / przekatna[i]! + (nowe / rz) * p[i]!;
    rz = nowe;
  }
  return x;
}
