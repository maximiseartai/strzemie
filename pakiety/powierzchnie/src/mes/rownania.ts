/**
 * Układ równań siatki: kolejność, macierz rzadka i rozkład LDLᵀ.
 *
 * Ramy mają własny rozkład w profilu (`uklady/statyka/macierz.ts`). Na siatce trójkątów zagęszczonej przy otworze profil wychodzi szeroki
 * i ten sam rozkład trwa 10 razy dłużej: 37 zamiast 3,7 ms przy 3300 równaniach. Dlatego tu jest osobny.
 */
import type { Siatka } from '../siatka/index.ts';

/** Kawałek macierzy: `ruchy` to numery ruchów siatki, a `k` macierz między nimi, wiersz po wierszu. */
export interface Wklad { ruchy: Int32Array; k: Float64Array }

export interface Rozklad {
  /** Numer równania każdego ruchu, -1 = zablokowany. */
  nr: Int32Array;
  /** Początki kolumn L, numery wierszy i wartości, bez jedynek na przekątnej. */
  od: Int32Array;
  wiersze: Int32Array;
  L: Float64Array;
  D: Float64Array;
  /** Ruchy, na których eliminacja się zatrzymała, i pełna macierz sztywności między nimi, gdy reszta płyty już się do nich dopasowała. */
  brzegowe: Int32Array;
  S: Float64Array;
}

/**
 * Kolejność węzłów z dzielenia siatki na połowy: najpierw obie połowy, a na końcu wierzchołki, które je rozdzielają. Macierz zostaje wtedy
 * prawie pusta. Środek boku stoi tuż przed swoim wcześniejszym wierzchołkiem.
 * @param srodki czy węzłami są też środki boków
 */
export function kolejnoscWezlow({ x, y, wierzcholki, trojkaty, srodki: s }: Siatka, srodki: boolean): Int32Array {
  const sasiedzi: number[][] = Array.from({ length: wierzcholki }, () => []);
  for (let t = 0; t < trojkaty.length; t += 3) for (let i = 0; i < 3; i++) {
    const [a, b] = [trojkaty[t + i]!, trojkaty[t + ((i + 1) % 3)]!];
    if (!sasiedzi[a]!.includes(b)) sasiedzi[a]!.push(b);
    if (!sasiedzi[b]!.includes(a)) sasiedzi[b]!.push(a);
  }
  const wynik: number[] = [];
  const czesc = new Uint8Array(wierzcholki);
  const dziel = (v: number[]): void => {
    if (v.length <= 2) { wynik.push(...v); return; }
    let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const i of v) {
      x0 = Math.min(x0, x[i]!); x1 = Math.max(x1, x[i]!);
      y0 = Math.min(y0, y[i]!); y1 = Math.max(y1, y[i]!);
    }
    const os = x1 - x0 > y1 - y0 ? x : y;
    v.sort((a, b) => os[a]! - os[b]!);
    const pol = v.length >> 1;
    v.forEach((i, k) => { czesc[i] = k < pol ? 1 : 2; });
    const [lewe, prawe] = [v.slice(0, pol), v.slice(pol)];
    const naStyku = (strona: number[], druga: number) => strona.filter((a) => sasiedzi[a]!.some((b) => czesc[b] === druga));
    const [l, p] = [naStyku(lewe, 2), naStyku(prawe, 1)];
    const rozdziela = new Set(l.length < p.length ? l : p);
    for (const i of v) czesc[i] = 0;
    dziel(lewe.filter((i) => !rozdziela.has(i)));
    dziel(prawe.filter((i) => !rozdziela.has(i)));
    wynik.push(...rozdziela);
  };
  dziel(Array.from({ length: wierzcholki }, (_, i) => i));
  if (!srodki) return Int32Array.from(wynik);
  const miejsce = new Int32Array(wierzcholki);
  wynik.forEach((v, i) => { miejsce[v] = i; });
  const przed: number[][] = Array.from({ length: wierzcholki }, () => []);
  const widziane = new Uint8Array(x.length);
  for (let t = 0; t < trojkaty.length; t += 3) for (let i = 0; i < 3; i++) {
    const m = s[t + i]!;
    if (widziane[m]) continue;
    widziane[m] = 1;
    przed[Math.min(miejsce[trojkaty[t + i]!]!, miejsce[trojkaty[t + ((i + 1) % 3)]!]!)]!.push(m);
  }
  return Int32Array.from(wynik.flatMap((v, i) => [...przed[i]!, v]));
}

/** Jaka część sztywności na przekątnej musi zostać po rozkładzie, żeby ruch uznać za podparty. */
const ZERO = 1e-12;

/**
 * Składa macierz i rozkłada ją na L·D·Lᵀ (metoda T. A. Davisa: drzewo eliminacji, potem kolumna po kolumnie).
 * `null` = powierzchnia się rusza, choć podpory na to nie wyglądały.
 * @param kolejnosc węzły w kolejności eliminacji, @param ruchow ile ruchów ma węzeł
 * @param elementy numery ruchów każdego elementu, po `naElement`, @param k ich macierze jedna za drugą
 * @param dodatkowe podpory, które wiążą ruchy kilku węzłów
 * @param brzegowe ruchy, które mają zostać na koniec, nierozwiązane: podpory, które mogą puścić
 */
export function rozloz(
  kolejnosc: Int32Array, ruchow: number, zablokowane: Uint8Array, elementy: Int32Array, naElement: number, k: Float64Array, dodatkowe: readonly Wklad[], brzegowe: Int32Array = new Int32Array(),
): Rozklad | null {
  const nr = new Int32Array(zablokowane.length).fill(-1);
  const naKoniec = new Uint8Array(zablokowane.length);
  for (const i of brzegowe) naKoniec[i] = 1;
  let n = 0;
  for (const w of kolejnosc) for (let i = ruchow * w; i < ruchow * w + ruchow; i++) if (!zablokowane[i] && !naKoniec[i]) nr[i] = n++;
  /** Tyle równań rozwiązujemy. Dalej są brzegowe. */
  const glowne = n;
  for (const i of brzegowe) nr[i] = n++;
  const m = brzegowe.length;
  const S = new Float64Array(m * m);

  // Górny trójkąt kolumnami. Wyrazy, które się powtarzają, zsumują się przy rozkładzie.
  const poczatki = new Int32Array(n + 1);
  const wszystkie = (f: (kolumna: number, wiersz: number, v: number) => void) => {
    for (let e = 0, a = 0; e < elementy.length; e += naElement) for (let i = 0; i < naElement; i++) {
      const c = nr[elementy[e + i]!]!;
      for (let j = 0; j < naElement; j++, a++) { const r = nr[elementy[e + j]!]!; if (r >= 0 && r <= c) f(c, r, k[a]!); }
    }
    for (const { ruchy, k: wk } of dodatkowe) for (let i = 0, a = 0; i < ruchy.length; i++) for (let j = 0; j < ruchy.length; j++, a++) {
      const [c, r] = [nr[ruchy[i]!]!, nr[ruchy[j]!]!];
      if (r >= 0 && r <= c) f(c, r, wk[a]!);
    }
  };
  wszystkie((c) => { poczatki[c + 1]!++; });
  for (let i = 0; i < n; i++) poczatki[i + 1]! += poczatki[i]!;
  const gdzie = poczatki.slice();
  const [w, A] = [new Int32Array(poczatki[n]!), new Float64Array(poczatki[n]!)];
  wszystkie((c, r, v) => { const q = gdzie[c]!++; w[q] = r; A[q] = v; });

  const rodzic = new Int32Array(n).fill(-1);
  const znacznik = new Int32Array(n);
  const ile = new Int32Array(n);
  for (let c = 0; c < n; c++) {
    znacznik[c] = c;
    for (let p = poczatki[c]!; p < poczatki[c + 1]!; p++) for (let i = w[p]!; znacznik[i] !== c; i = rodzic[i]!) {
      if (rodzic[i] === -1) rodzic[i] = c;
      ile[i]!++;
      znacznik[i] = c;
    }
  }
  const od = new Int32Array(n + 1);
  for (let c = 0; c < n; c++) od[c + 1] = od[c]! + ile[c]!;
  const [wiersze, L, D] = [new Int32Array(od[n]!), new Float64Array(od[n]!), new Float64Array(n)];
  const Y = new Float64Array(n);
  const stos = new Int32Array(n);
  ile.fill(0);
  znacznik.fill(-1);
  for (let c = 0; c < n; c++) {
    let gora = n;
    znacznik[c] = c;
    for (let p = poczatki[c]!; p < poczatki[c + 1]!; p++) {
      let i = w[p]!;
      Y[i]! += A[p]!;
      let dlugosc = 0;
      for (; znacznik[i] !== c; i = rodzic[i]!) { stos[dlugosc++] = i; znacznik[i] = c; }
      while (dlugosc > 0) stos[--gora] = stos[--dlugosc]!;
    }
    const pelna = Y[c]!;
    let d = pelna;
    Y[c] = 0;
    for (; gora < n; gora++) {
      const i = stos[gora]!;
      const v = Y[i]!;
      Y[i] = 0;
      if (i >= glowne) {
        S[(c - glowne) * m + i - glowne] = S[(i - glowne) * m + c - glowne] = v;
        continue;
      }
      const koniec = od[i]! + ile[i]!;
      for (let p = od[i]!; p < koniec; p++) Y[wiersze[p]!]! -= L[p]! * v;
      const l = v / D[i]!;
      d -= l * v;
      wiersze[koniec] = c;
      L[koniec] = l;
      ile[i]!++;
    }
    if (c >= glowne) { S[(c - glowne) * (m + 1)] = d; continue; }
    if (d <= ZERO * pelna) return null;
    D[c] = d;
  }
  return { nr, od, wiersze, L, D: D.subarray(0, glowne), brzegowe, S };
}

/** Pierwsza połowa rozwiązania. Na końcu wyniku stoją siły, które przypadają na ruchy brzegowe, gdy reszta płyty dopasowała się do obciążenia. */
export function naBrzeg({ nr, od, wiersze, L, D, brzegowe }: Rozklad, f: Float64Array): Float64Array {
  const x = new Float64Array(D.length + brzegowe.length);
  for (let i = 0; i < nr.length; i++) if (nr[i]! >= 0) x[nr[i]!] = f[i]!;
  for (let c = 0; c < D.length; c++) for (let p = od[c]!; p < od[c + 1]!; p++) x[wiersze[p]!]! -= L[p]! * x[c]!;
  return x;
}

/** Druga połowa: na końcu `x` stoją już znane ruchy brzegowe. Oddaje ruch każdego węzła, a zablokowane mają zero. */
export function zBrzegu({ nr, od, wiersze, L, D }: Rozklad, x: Float64Array): Float64Array {
  for (let c = D.length - 1; c >= 0; c--) {
    let s = x[c]! / D[c]!;
    for (let p = od[c]!; p < od[c + 1]!; p++) s -= L[p]! * x[wiersze[p]!]!;
    x[c] = s;
  }
  const u = new Float64Array(nr.length);
  for (let i = 0; i < nr.length; i++) if (nr[i]! >= 0) u[i] = x[nr[i]!]!;
  return u;
}

/** Ruchy węzłów od sił `f`, podanych przy każdym ruchu, gdy żaden ruch nie jest brzegowy. */
export const ruchyOd = (rozklad: Rozklad, f: Float64Array): Float64Array => zBrzegu(rozklad, naBrzeg(rozklad, f));

/** Rozwiązuje mały pełny układ z macierzą symetryczną dodatnią (Cholesky, w miejscu). `null` = macierz nie jest dodatnia. */
export function rozwiazPelny(K: Float64Array, n: number, f: Float64Array): Float64Array | null {
  for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) {
    let s = K[i * n + j]!;
    for (let k = 0; k < j; k++) s -= K[i * n + k]! * K[j * n + k]!;
    if (i === j && !(s > 0)) return null;
    K[i * n + j] = i === j ? Math.sqrt(s) : s / K[j * n + j]!;
  }
  const x = f.slice();
  for (let i = 0; i < n; i++) { let s = x[i]!; for (let k = 0; k < i; k++) s -= K[i * n + k]! * x[k]!; x[i] = s / K[i * n + i]!; }
  for (let i = n - 1; i >= 0; i--) { let s = x[i]!; for (let k = i + 1; k < n; k++) s -= K[k * n + i]! * x[k]!; x[i] = s / K[i * n + i]!; }
  return x;
}

/** Siły, których elementy potrzebują przy zablokowanych ruchach: K·u − f. Gdzie indziej zostaje niedokładność rozwiązania. */
export function niezrownowazone(elementy: Int32Array, naElement: number, k: Float64Array, u: Float64Array, f: Float64Array): Float64Array {
  const r = new Float64Array(u.length);
  for (let i = 0; i < r.length; i++) r[i] = -f[i]!;
  for (let e = 0, a = 0; e < elementy.length; e += naElement) for (let i = 0; i < naElement; i++) {
    let s = 0;
    for (let j = 0; j < naElement; j++, a++) s += k[a]! * u[elementy[e + j]!]!;
    r[elementy[e + i]!]! += s;
  }
  return r;
}

/** Podpora, która trzyma średnie przesunięcie, a nie każdy punkt z osobna: s·c·cᵀ. */
export function podporaSredniej(ruchy: Int32Array, c: Float64Array, sztywnosc: number): Wklad {
  const n = ruchy.length;
  const k = new Float64Array(n * n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) k[i * n + j] = sztywnosc * c[i]! * c[j]!;
  return { ruchy, k };
}
