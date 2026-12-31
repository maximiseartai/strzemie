/**
 * Podział obszaru na trójkąty: triangulacja Delaunaya z zagęszczaniem. Punkt dokłada się tam, gdzie trójkąt jest za duży albo za ostry,
 * a odcinek brzegu dzieli się na pół, gdy punkt wypadłby za blisko niego (algorytm Rupperta).
 *
 * Liczymy na siatce liczb całkowitych, około 1 µm. Wtedy pytanie „po której stronie” ma w double odpowiedź dokładną, a „czy w okręgu” dokładną
 * po sięgnięciu do BigInt w wątpliwych miejscach. Bez tego przeciągany otwór co jakiś czas zatrzymywałby program na punktach w jednej linii.
 */
import type { Punkt } from '../schemat.ts';

/** Odcinek, którego siatka nie może przeciąć. Jeden `znak` mają wszystkie kawałki tej samej krawędzi. */
export interface Odcinek { a: number; b: number; znak: number; /** Czy oddziela beton od pustki. */ brzeg: boolean }

export interface Trojkaty {
  x: Float64Array;
  y: Float64Array;
  /** Po trzy numery punktów, przeciwnie do ruchu wskazówek zegara. */
  trojkaty: Int32Array;
  /** Znak odcinka na boku od i-tego do następnego punktu, 0 = zwykły bok. */
  znaki: Int32Array;
}

const NA_SIATCE = 2 ** 23;
/** Stosunek promienia okręgu do najkrótszego boku, od którego trójkąt jest za ostry. Najmniejszy kąt ma wtedy 25°. */
const ZA_OSTRY = 1 / (2 * Math.sin((25 * Math.PI) / 180));
/** Promień okręgu trójkąta równobocznego o boku 1. */
const ROWNOBOCZNY = 1 / Math.sqrt(3);
/** Bliżej niż ta część pożądanego boku punktów już nie dokładamy. Dzięki temu zagęszczanie zawsze się kończy. */
const NAJBLIZEJ = 0.45;

/**
 * @param punkty najpierw wszystkie punkty brzegu i odcinków, potem punkty, które mają być węzłami
 * @param bok pożądana długość boku w danym miejscu, m
 */
export function podziel(punkty: readonly Punkt[], odcinki: readonly Odcinek[], bok: (x: number, y: number) => number): Trojkaty {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const { x, y } of punkty) [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
  const skala = NA_SIATCE / Math.max(x1 - x0, y1 - y0);
  const X: number[] = [];
  const Y: number[] = [];
  /** Numer trójkąta, w którym jest punkt. */
  const przy: number[] = [];
  const V: number[] = [];
  /** Sąsiad za bokiem i-tym, -1 = nic. */
  const S: number[] = [];
  const Z: number[] = [];
  const w: number[] = [];
  const wolne: number[] = [];
  const znakBrzegu = new Set(odcinki.filter((o) => o.brzeg).map((o) => o.znak));

  const strona = (a: number, b: number, px: number, py: number): number => (X[b]! - X[a]!) * (py - Y[a]!) - (Y[b]! - Y[a]!) * (px - X[a]!);
  const wOkregu = (t: number, px: number, py: number): boolean => {
    const [a, b, c] = [V[3 * t]!, V[3 * t + 1]!, V[3 * t + 2]!];
    const [ax, ay, bx, by, cx, cy] = [X[a]! - px, Y[a]! - py, X[b]! - px, Y[b]! - py, X[c]! - px, Y[c]! - py];
    const [m1, m2, m3] = [ax * by - bx * ay, bx * cy - cx * by, cx * ay - ax * cy];
    const [q1, q2, q3] = [cx * cx + cy * cy, ax * ax + ay * ay, bx * bx + by * by];
    const d = m1 * q1 + m2 * q2 + m3 * q3;
    if (Math.abs(d) > 1e-15 * (Math.abs(m1) * q1 + Math.abs(m2) * q2 + Math.abs(m3) * q3)) return d > 0;
    return BigInt(m1) * BigInt(q1) + BigInt(m2) * BigInt(q2) + BigInt(m3) * BigInt(q3) > 0n;
  };
  const punkt = (px: number, py: number): number => { X.push(px); Y.push(py); przy.push(-1); return X.length - 1; };
  const nowyTrojkat = (a: number, b: number, c: number, wewnatrz: number): number => {
    const t = wolne.pop() ?? w.length;
    [V[3 * t], V[3 * t + 1], V[3 * t + 2]] = [a, b, c];
    S[3 * t] = S[3 * t + 1] = S[3 * t + 2] = -1;
    Z[3 * t] = Z[3 * t + 1] = Z[3 * t + 2] = 0;
    w[t] = wewnatrz;
    przy[a] = przy[b] = przy[c] = t;
    return t;
  };
  const bokDo = (t: number, u: number): number => (S[3 * t] === u ? 0 : S[3 * t + 1] === u ? 1 : 2);

  /** Trójkąt z punktem w środku albo na boku, idąc od `t`. */
  const znajdz = (px: number, py: number, start: number): number => {
    let t = start;
    for (let krok = 0; krok < 4 * w.length; krok++) {
      let dalej = -1;
      for (let j = 0; j < 3 && dalej < 0; j++) {
        const i = (j + krok) % 3;
        if (strona(V[3 * t + i]!, V[3 * t + ((i + 1) % 3)]!, px, py) < 0) dalej = S[3 * t + i]!;
      }
      if (dalej < 0) return t;
      t = dalej;
    }
    return -1;
  };

  /** Wnęka: trójkąty, których okręgi zawierają punkt. `boki` to jej brzeg. */
  const wneka: number[] = [];
  const boki: { a: number; b: number; za: number; znak: number; w: number }[] = [];
  const znacznik: number[] = [];
  let obieg = 0;
  /** @param przez odcinek, który ten punkt dzieli, albo null */
  const zbierzWneke = (px: number, py: number, start: readonly number[], przez: readonly [number, number] | null): boolean => {
    obieg++;
    wneka.length = 0;
    for (const t of start) { wneka.push(t); znacznik[t] = obieg; }
    const dzielony = (a: number, b: number) => przez !== null && ((a === przez[0] && b === przez[1]) || (a === przez[1] && b === przez[0]));
    for (let k = 0; k < wneka.length; k++) {
      const t = wneka[k]!;
      for (let i = 0; i < 3; i++) {
        const u = S[3 * t + i]!;
        if (u < 0 || znacznik[u] === obieg || Z[3 * t + i]! !== 0) continue;
        if (wOkregu(u, px, py)) { wneka.push(u); znacznik[u] = obieg; }
      }
    }
    for (;;) {
      boki.length = 0;
      let zla = -1;
      for (const t of wneka) {
        if (znacznik[t] !== obieg) continue;
        for (let i = 0; i < 3; i++) {
          const [a, b, u] = [V[3 * t + i]!, V[3 * t + ((i + 1) % 3)]!, S[3 * t + i]!];
          if (u >= 0 && znacznik[u] === obieg) continue;
          if (dzielony(a, b)) continue;
          if (strona(a, b, px, py) <= 0) zla = t;
          boki.push({ a, b, za: u, znak: Z[3 * t + i]!, w: w[t]! });
        }
      }
      if (zla < 0) return true;
      if (start.includes(zla)) return false;
      znacznik[zla] = 0;
    }
  };
  /** Wypełnia wnękę trójkątami wokół nowego punktu. Oddaje ich numery. */
  const wypelnij = (p: number, przez: readonly [number, number] | null, znak: number): number[] => {
    for (const t of wneka) if (znacznik[t] === obieg) { wolne.push(t); w[t] = -1; }
    const odPoczatku = new Map<number, number>();
    const nowe = boki.map((o) => {
      const t = nowyTrojkat(o.a, o.b, p, o.w);
      S[3 * t] = o.za;
      Z[3 * t] = o.znak;
      if (o.za >= 0) for (let i = 0; i < 3; i++) if (V[3 * o.za + i] === o.b && V[3 * o.za + ((i + 1) % 3)] === o.a) S[3 * o.za + i] = t;
      odPoczatku.set(o.a, t);
      return t;
    });
    for (const t of nowe) {
      const u = odPoczatku.get(V[3 * t + 1]!);
      if (u !== undefined) { S[3 * t + 1] = u; S[3 * u + 2] = t; }
    }
    if (przez) for (const t of nowe) {
      if (przez.includes(V[3 * t + 1]!)) Z[3 * t + 1] = znak;
      if (przez.includes(V[3 * t]!)) Z[3 * t + 2] = znak;
    }
    return nowe;
  };

  // Trójkąt, w którym mieści się wszystko.
  const M = NA_SIATCE;
  for (const [a, b] of [[-M, -M], [3 * M, -M], [M / 2, 3 * M]] as const) punkt(a, b);
  nowyTrojkat(0, 1, 2, 0);
  let ostatni = 0;
  const wstaw = (px: number, py: number): number => {
    const t = znajdz(px, py, ostatni);
    for (let i = 0; i < 3; i++) if (X[V[3 * t + i]!] === px && Y[V[3 * t + i]!] === py) return V[3 * t + i]!;
    if (!zbierzWneke(px, py, [t], null)) return -1;
    const p = punkt(px, py);
    ostatni = wypelnij(p, null, 0)[0]!;
    return p;
  };
  const zSiatki = (p: Punkt): [number, number] => [Math.round((p.x - x0) * skala), Math.round((p.y - y0) * skala)];
  const numery = punkty.map((p) => wstaw(...zSiatki(p)));

  /** Trójkąt i bok od a do b, albo null, gdy takiego boku nie ma. */
  const bokMiedzy = (a: number, b: number): { t: number; i: number } | null => {
    const start = przy[a]!;
    let t = start;
    do {
      const i = V[3 * t] === a ? 0 : V[3 * t + 1] === a ? 1 : 2;
      if (V[3 * t + ((i + 1) % 3)] === b) return { t, i };
      t = S[3 * t + ((i + 2) % 3)]!;
    } while (t !== start && t >= 0);
    return null;
  };
  // Odcinek, którego nie ma wśród boków, dzielimy na pół, aż będzie.
  const kolejka = odcinki.map((o) => ({ ...o, a: numery[o.a]!, b: numery[o.b]! })).filter((o) => o.a !== o.b);
  for (let o = kolejka.pop(); o; o = kolejka.pop()) {
    const [tam, zPowrotem] = [bokMiedzy(o.a, o.b), bokMiedzy(o.b, o.a)];
    if (tam && zPowrotem) {
      Z[3 * tam.t + tam.i] = Z[3 * zPowrotem.t + zPowrotem.i] = o.znak;
      continue;
    }
    const m = wstaw(Math.round((X[o.a]! + X[o.b]!) / 2), Math.round((Y[o.a]! + Y[o.b]!) / 2));
    if (m >= 0 && m !== o.a && m !== o.b) kolejka.push({ ...o, b: m }, { ...o, a: m });
  }
  // Beton jest po drugiej stronie nieparzystej liczby brzegów.
  const odZewnatrz = [przy[0]!];
  const widziane = new Set(odZewnatrz);
  for (const t of odZewnatrz) for (let i = 0; i < 3; i++) {
    const u = S[3 * t + i]!;
    if (u < 0 || widziane.has(u)) continue;
    w[u] = znakBrzegu.has(Z[3 * t + i]!) ? 1 - w[t]! : w[t]!;
    widziane.add(u);
    odZewnatrz.push(u);
  }

  const dlugosc = (a: number, b: number) => Math.hypot(X[a]! - X[b]!, Y[a]! - Y[b]!);
  const bokTu = (px: number, py: number) => bok(px / skala + x0, py / skala + y0) * skala;
  const doSprawdzenia: number[] = [];
  for (let t = 0; t < w.length; t++) if (w[t] === 1) doSprawdzenia.push(t);
  /** Dzieli odcinek na pół. Oddaje, czy się udało. */
  const jestWSrodku = (t: number): boolean => w[t] === 1;

  const podzielOdcinek = (a: number, b: number): boolean => {
    const [px, py] = [Math.round((X[a]! + X[b]!) / 2), Math.round((Y[a]! + Y[b]!) / 2)];
    if (dlugosc(a, b) < 2 * NAJBLIZEJ * bokTu(px, py)) return false;
    const [tam, zPowrotem] = [bokMiedzy(a, b)!, bokMiedzy(b, a)!];
    const znak = Z[3 * tam.t + tam.i]!;
    if (!zbierzWneke(px, py, [tam.t, zPowrotem.t], [a, b])) return false;
    // Punkt na odcinku nie może być bliżej innego odcinka niż własnych końców, bo wtedy dzieliłyby się nawzajem bez końca.
    for (const o of boki) if (o.znak !== 0 && naPrzekatnej(o.a, o.b, px, py) && dlugosc(o.a, o.b) < 1.2 * dlugosc(a, b)) return false;
    for (const t of wypelnij(punkt(px, py), [a, b], znak)) if (w[t] === 1) doSprawdzenia.push(t);
    return true;
  };
  /** Czy punkt leży w okręgu, którego średnicą jest odcinek. */
  const naPrzekatnej = (a: number, b: number, px: number, py: number): boolean => (X[a]! - px) * (X[b]! - px) + (Y[a]! - py) * (Y[b]! - py) < 0;

  for (let nr = 0; nr < doSprawdzenia.length && X.length < 40_000; nr++) {
    const t = doSprawdzenia[nr]!;
    if (w[t] !== 1) continue;
    const [a, b, c] = [V[3 * t]!, V[3 * t + 1]!, V[3 * t + 2]!];
    const [bx, by, cx, cy] = [X[b]! - X[a]!, Y[b]! - Y[a]!, X[c]! - X[a]!, Y[c]! - Y[a]!];
    const d = 2 * (bx * cy - by * cx);
    const [bb, cc] = [bx * bx + by * by, cx * cx + cy * cy];
    const [ux, uy] = [(cy * bb - by * cc) / d, (bx * cc - cx * bb) / d];
    const promien = Math.hypot(ux, uy);
    const najkrotszy = Math.sqrt(Math.min(bb, cc, (bx - cx) ** 2 + (by - cy) ** 2));
    const chciany = bokTu((X[a]! + X[b]! + X[c]!) / 3, (Y[a]! + Y[b]! + Y[c]!) / 3);
    if (promien <= 1.1 * ROWNOBOCZNY * chciany && promien <= ZA_OSTRY * najkrotszy) continue;
    if (promien < NAJBLIZEJ * chciany) continue;
    const [px, py] = [Math.round(X[a]! + ux), Math.round(Y[a]! + uy)];
    // Idziemy do środka okręgu. Gdy po drodze stoi odcinek, to on jest za długi.
    let [u, przeszkoda] = [t, null as [number, number] | null];
    for (let krok = 0; krok < 200 && !przeszkoda; krok++) {
      let i = 0;
      while (i < 3 && strona(V[3 * u + i]!, V[3 * u + ((i + 1) % 3)]!, px, py) >= 0) i++;
      if (i === 3) break;
      if (Z[3 * u + i] !== 0) przeszkoda = [V[3 * u + i]!, V[3 * u + ((i + 1) % 3)]!];
      else u = S[3 * u + i]!;
    }
    if (przeszkoda) {
      if (podzielOdcinek(...przeszkoda) && jestWSrodku(t)) doSprawdzenia.push(t);
      continue;
    }
    if (!zbierzWneke(px, py, [u], null)) continue;
    const zajety = boki.find((o) => o.znak !== 0 && naPrzekatnej(o.a, o.b, px, py));
    if (zajety) {
      if (podzielOdcinek(zajety.a, zajety.b) && jestWSrodku(t)) doSprawdzenia.push(t);
      continue;
    }
    for (const n of wypelnij(punkt(px, py), null, 0)) if (w[n] === 1) doSprawdzenia.push(n);
  }

  // Wygładzanie: wolny punkt idzie w środek sąsiadów, a potem boki się przekładają.
  const staly = new Uint8Array(X.length);
  for (let i = 0; i < 3; i++) staly[i] = 1;
  for (const p of numery) if (p >= 0) staly[p] = 1;
  for (let t = 0; t < w.length; t++) for (let i = 0; i < 3; i++) if (w[t]! >= 0 && Z[3 * t + i] !== 0) staly[V[3 * t + i]!] = staly[V[3 * t + ((i + 1) % 3)]!] = 1;
  const przeloz = () => {
    const stos: number[] = [];
    for (let t = 0; t < w.length; t++) if (w[t] === 1) stos.push(t);
    while (stos.length > 0) {
      const t = stos.pop()!;
      for (let i = 0; i < 3; i++) {
        const u = S[3 * t + i]!;
        if (u < 0 || Z[3 * t + i] !== 0) continue;
        const j = bokDo(u, t);
        const d = V[3 * u + ((j + 2) % 3)]!;
        if (!wOkregu(t, X[d]!, Y[d]!)) continue;
        // Bok a–b między trójkątami (a, b, c) i (b, a, d) zamienia się w c–d.
        const [a, b, c] = [V[3 * t + i]!, V[3 * t + ((i + 1) % 3)]!, V[3 * t + ((i + 2) % 3)]!];
        const [bc, ca] = [3 * t + ((i + 1) % 3), 3 * t + ((i + 2) % 3)];
        const [ad, db] = [3 * u + ((j + 1) % 3), 3 * u + ((j + 2) % 3)];
        const sasiedzi = [S[bc]!, S[ca]!, S[ad]!, S[db]!] as const;
        const znaki = [Z[bc]!, Z[ca]!, Z[ad]!, Z[db]!] as const;
        // t = (a, d, c), u = (d, b, c)
        [V[3 * t], V[3 * t + 1], V[3 * t + 2]] = [a, d, c];
        [V[3 * u], V[3 * u + 1], V[3 * u + 2]] = [d, b, c];
        [S[3 * t], S[3 * t + 1], S[3 * t + 2]] = [sasiedzi[2], u, sasiedzi[1]];
        [Z[3 * t], Z[3 * t + 1], Z[3 * t + 2]] = [znaki[2], 0, znaki[1]];
        [S[3 * u], S[3 * u + 1], S[3 * u + 2]] = [sasiedzi[3], sasiedzi[0], t];
        [Z[3 * u], Z[3 * u + 1], Z[3 * u + 2]] = [znaki[3], znaki[0], 0];
        if (sasiedzi[2] >= 0) S[3 * sasiedzi[2] + bokDo(sasiedzi[2], u)] = t;
        if (sasiedzi[0] >= 0) S[3 * sasiedzi[0] + bokDo(sasiedzi[0], t)] = u;
        przy[a] = przy[c] = przy[d] = t;
        przy[b] = u;
        stos.push(t, u);
        break;
      }
    }
  };
  for (let raz = 0; raz < 4; raz++) {
    for (let p = 3; p < X.length; p++) {
      if (staly[p]) continue;
      const wokol: number[] = [];
      let [sx, sy, ile] = [0, 0, 0];
      const start = przy[p]!;
      let t = start;
      do {
        const i = V[3 * t] === p ? 0 : V[3 * t + 1] === p ? 1 : 2;
        const [a, b] = [V[3 * t + ((i + 1) % 3)]!, V[3 * t + ((i + 2) % 3)]!];
        wokol.push(a, b);
        sx += X[a]!;
        sy += Y[a]!;
        ile++;
        t = S[3 * t + i]!;
      } while (t !== start);
      const [px, py] = [Math.round(sx / ile), Math.round(sy / ile)];
      let dobrze = true;
      for (let k = 0; k < wokol.length && dobrze; k += 2) dobrze = strona(wokol[k]!, wokol[k + 1]!, px, py) > 0;
      if (dobrze) [X[p], Y[p]] = [px, py];
    }
    przeloz();
  }

  // Wynik ma tylko punkty, które do czegoś należą, a podane punkty wracają na dokładne miejsce.
  const nowyNumer = new Int32Array(X.length).fill(-1);
  const [x, y, trojkaty, znaki]: [number[], number[], number[], number[]] = [[], [], [], []];
  const podane = new Map(numery.map((p, i) => [p, punkty[i]!]));
  for (let t = 0; t < w.length; t++) {
    if (w[t] !== 1) continue;
    for (let i = 0; i < 3; i++) {
      const p = V[3 * t + i]!;
      if (nowyNumer[p]! < 0) {
        nowyNumer[p] = x.length;
        const q = podane.get(p);
        x.push(q ? q.x : X[p]! / skala + x0);
        y.push(q ? q.y : Y[p]! / skala + y0);
      }
      trojkaty.push(nowyNumer[p]!);
      znaki.push(Z[3 * t + i]!);
    }
  }
  return { x: Float64Array.from(x), y: Float64Array.from(y), trojkaty: Int32Array.from(trojkaty), znaki: Int32Array.from(znaki) };
}
