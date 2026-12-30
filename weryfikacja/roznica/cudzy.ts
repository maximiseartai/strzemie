/**
 * Drugi program do belek, niezależny od silnika: macierz sztywności zamiast równania trzech momentów, przegląd wszystkich układów obciążeń
 * i wzory na przekrój napisane od nowa. Udaje Robota albo kartkę, więc dostaje te same dane i celowo wprowadzony powód różnicy.
 */

export interface Belka {
  /** Rozpiętości przęseł, m. Podpory stoją na obu końcach i między przęsłami. */
  przesla: number[];
  /** Szerokość podpór, mm. */
  t: number;
  g: number;
  q: number;
  /** Siła stała w środku przęsła `nr`. */
  P: { nr: number; P: number } | null;
  bw: number;
  h: number;
  /** Półka u góry. null = prostokąt. */
  polka: { bf: number; hf: number } | null;
  fck: number;
  Ecm: number;
  c: number;
  fiS: number;
  dol: { n: number; fi: number };
  gora: { n: number; fi: number };
}

/** To, co ten program robi po swojemu. Bez zmian liczy tak jak Strzemię. */
export interface Ustawienia {
  kombinacja: '6.10' | '6.10ab';
  ciezar: boolean;
  gammaG: number;
  gammaQ: number;
  uklady: 'najgorsze' | 'cala';
  ciezarPrzeslami: boolean;
  /** Sztywność podpór w środku, kN/m. */
  k: number;
  /** Moment nad podporą w środku, 5.3.2.2: szczyt mniejszy o F_Ed,sup·t/8 (5.9), moment w osi albo w licu. */
  nadPodpora: 'szczyt' | 'os' | 'lico';
  /** m od największej wartości, w prawo dodatnie. */
  obok: number;
  dc: number;
  gammaC: number;
  fyd: number;
  prostokat: boolean;
  sciskane: boolean;
  blok: boolean;
  psi0: number;
  /** Inna wytrzymałość betonu, MPa. 0 = taka jak w danych. */
  fck: number;
  /** Lewy koniec belki nie może się obrócić. */
  utwierdzona: boolean;
}

export const ZWYKLE: Ustawienia = {
  kombinacja: '6.10ab', ciezar: true, gammaG: 1.35, gammaQ: 1.5, uklady: 'najgorsze', ciezarPrzeslami: false, k: Infinity, nadPodpora: 'szczyt', obok: 0, dc: 0,
  gammaC: 1.4, fyd: 500 / 1.15, prostokat: false, sciskane: true, blok: false, psi0: 0.7, fck: 0, utwierdzona: false,
};

const NA_PRZESLO = 40;
const SZTYWNA = 1e13;

interface Pole { M: number[]; V: [number, number][]; w: number[]; R: number[] }

/** Banachiewicz na macierzy pasmowej o półszerokości 3. */
function rozklad(K: number[][]): number[][] {
  const n = K.length;
  const L = K.map((w) => w.slice());
  for (let i = 0; i < n; i++) {
    for (let d = 3; d >= 0; d--) {
      const j = i - d;
      if (j < 0) continue;
      let s = K[i]![d]!;
      for (let e = d + 1; e <= 3; e++) if (i - e >= 0 && e - d <= 3) s -= L[i]![e]! * L[j]![e - d]!;
      L[i]![d] = d === 0 ? Math.sqrt(s) : s / L[j]![0]!;
    }
  }
  return L;
}
function rozwiaz(L: number[][], f: number[]): number[] {
  const y = f.slice();
  for (let i = 0; i < y.length; i++) {
    for (let d = 1; d <= 3 && i - d >= 0; d++) y[i]! -= L[i]![d]! * y[i - d]!;
    y[i]! /= L[i]![0]!;
  }
  for (let i = y.length - 1; i >= 0; i--) {
    y[i]! /= L[i]![0]!;
    for (let d = 1; d <= 3 && i - d >= 0; d++) y[i - d]! -= L[i]![d]! * y[i]!;
  }
  return y;
}

export function policz(b: Belka, u: Ustawienia) {
  const EI = b.Ecm * bezwladnosc(b) * 1e-9;
  const n = b.przesla.length * NA_PRZESLO;
  const l = b.przesla.flatMap((L) => Array.from({ length: NA_PRZESLO }, () => L / NA_PRZESLO));
  const x = [0];
  for (const d of l) x.push(x.at(-1)! + d);
  const K = Array.from({ length: 2 * (n + 1) }, () => [0, 0, 0, 0]);
  l.forEach((e, k) => {
    const s = EI / e ** 3;
    const k4 = [[12, 6 * e, -12, 6 * e], [6 * e, 4 * e * e, -6 * e, 2 * e * e], [-12, -6 * e, 12, -6 * e], [6 * e, 2 * e * e, -6 * e, 4 * e * e]];
    for (let i = 0; i < 4; i++) for (let j = 0; j <= i; j++) K[2 * k + i]![i - j]! += s * k4[i]![j]!;
  });
  const podpory = Array.from({ length: b.przesla.length + 1 }, (_, i) => i * NA_PRZESLO);
  const sztywnosci = podpory.map((_, i) => (i > 0 && i < podpory.length - 1 && Number.isFinite(u.k) ? u.k : SZTYWNA));
  podpory.forEach((w, i) => { K[2 * w]![0]! += sztywnosci[i]!; });
  if (u.utwierdzona) K[1]![0]! += SZTYWNA;
  const L = rozklad(K);
  /** Obciążenie równomierne na wybranych przęsłach i siły w węzłach, w dół dodatnie. */
  const pole = (q: (nr: number) => number, sily: Map<number, number> = new Map()): Pole => {
    const f = Array.from({ length: 2 * (n + 1) }, () => 0);
    l.forEach((e, k) => {
      const qe = q(Math.floor(k / NA_PRZESLO));
      f[2 * k]! += (qe * e) / 2; f[2 * k + 1]! += (qe * e * e) / 12; f[2 * k + 2]! += (qe * e) / 2; f[2 * k + 3]! -= (qe * e * e) / 12;
    });
    for (const [w, P] of sily) f[2 * w]! += P;
    const d = rozwiaz(L, f);
    const M = Array.from({ length: n + 1 }, () => 0);
    const V: [number, number][] = Array.from({ length: n + 1 }, () => [0, 0]);
    l.forEach((e, k) => {
      const qe = q(Math.floor(k / NA_PRZESLO));
      const [w1, t1, w2, t2] = [d[2 * k]!, d[2 * k + 1]!, d[2 * k + 2]!, d[2 * k + 3]!];
      const trzecia = (12 * w1 + 6 * e * t1 - 12 * w2 + 6 * e * t2) / e ** 3;
      M[k] = -EI * ((-6 * w1 - 4 * e * t1 + 6 * w2 - 2 * e * t2) / e ** 2) - (qe * e * e) / 12;
      V[k]![1] = -EI * trzecia + (qe * e) / 2;
      V[k + 1]![0] = -EI * trzecia - (qe * e) / 2;
      if (k === n - 1) M[n] = 0;
    });
    return { M, V, w: M.map((_, i) => d[2 * i]!), R: podpory.map((w, i) => sztywnosci[i]! * d[2 * w]!) };
  };

  const wlasny = u.ciezar ? (25 * pole2(b)) / 1e6 : 0;
  const sila = (nr: number) => (b.P && b.P.nr === nr ? new Map([[nr * NA_PRZESLO + NA_PRZESLO / 2, b.P.P]]) : new Map<number, number>());
  /** Każde obciążenie stałe osobno, bo każde może szkodzić gdzie indziej. */
  const osobne = [b.przesla.map((_, nr) => pole((k) => (k === nr ? b.g + wlasny : 0))), ...(b.P ? [b.przesla.map((_, nr) => pole(() => 0, sila(nr)))] : [])];
  const stale = osobne.flat();
  const zmienne = b.przesla.map((_, nr) => pole((k) => (k === nr ? b.q : 0)));
  const reguly = u.kombinacja === '6.10' ? [[u.gammaG, u.gammaQ]] : [[u.gammaG, u.gammaQ * u.psi0], [0.85 * u.gammaG, u.gammaQ]];
  const ile = b.przesla.length;
  /** Największy skutek po wszystkich kombinacjach i układach. */
  const najgorszy = (skutek: (p: Pole) => number, znak: 1 | -1): number => {
    const G = osobne.map((o) => o.map((p) => znak * skutek(p)));
    const Q = zmienne.map((p) => znak * skutek(p));
    let naj = -Infinity;
    for (const [gG, gQ] of reguly) {
      for (let maska = 0; maska < 2 ** ile; maska++) {
        if (u.uklady === 'cala' && maska !== 0 && maska !== 2 ** ile - 1) continue;
        const zQ = Q.reduce((s, v, i) => ((maska >> i) & 1 ? s + gQ! * v : s), 0);
        const dolna = Math.min(1, u.gammaG);
        const zG = (u.ciezarPrzeslami ? G.flat() : G.map((o) => o.reduce((s, v) => s + v, 0))).reduce((s, v) => s + (v > 0 ? gG! : dolna) * v, 0);
        naj = Math.max(naj, zG + zQ);
      }
    }
    return znak * naj;
  };
  const wezel = (miejsce: number): [number, number] => {
    let i = 0;
    while (i < n - 1 && x[i + 1]! <= miejsce) i++;
    return [i, (miejsce - x[i]!) / (x[i + 1]! - x[i]!)];
  };
  const M = (miejsce: number, znak: 1 | -1) => { const [i, f] = wezel(miejsce); return najgorszy((p) => p.M[i]! + (p.M[i + 1]! - p.M[i]!) * f, znak); };

  const wPrzesle = (nr: number): number => {
    let naj = { i: 0, M: -Infinity };
    for (let i = nr * NA_PRZESLO; i <= (nr + 1) * NA_PRZESLO; i++) {
      const v = najgorszy((p) => p.M[i]!, 1);
      if (v > naj.M) naj = { i, M: v };
    }
    return u.obok === 0 ? naj.M : M(Math.min(Math.max(x[naj.i]! + u.obok, 0), x.at(-1)!), 1);
  };
  const nadPodpora = (nr: number): number => {
    const os = x[podpory[nr]!]!;
    const t = b.t / 1000;
    if (u.obok !== 0) {
      // Reakcja rozłożona na szerokości t zmniejsza moment w odległości a od osi o R·(t/2 − a)²/(2t), a w samej osi o R·t/8.
      const [i, f] = wezel(os + u.obok);
      const mniej = u.nadPodpora === 'szczyt' ? Math.max(0, t / 2 - Math.abs(u.obok)) ** 2 / (2 * t) : 0;
      return najgorszy((p) => p.M[i]! + (p.M[i + 1]! - p.M[i]!) * f + p.R[nr]! * mniej, -1);
    }
    if (u.nadPodpora === 'lico') return Math.min(M(os - t / 2, -1), M(os + t / 2, -1));
    // F i M są z tego samego układu obciążeń, więc odejmujemy przed szukaniem najgorszego.
    return najgorszy((p) => p.M[podpory[nr]!]! + (u.nadPodpora === 'szczyt' ? (p.R[nr]! * t) / 8 : 0), -1);
  };
  const d = b.h - b.c - u.dc - b.fiS - b.dol.fi / 2;
  const dGora = b.h - b.c - u.dc - b.fiS - b.gora.fi / 2;
  return {
    wPrzesle, nadPodpora, d,
    reakcja: (nr: number) => najgorszy((p) => p.R[nr]!, 1),
    ugiecieSprezyste: (nr: number, psi2: number) => {
      const i = nr * NA_PRZESLO + NA_PRZESLO / 2;
      const wDol = zmienne.map((p) => p.w[i]!);
      const zloz = (j: number) => stale.reduce((s, p) => s + p.w[j]!, 0) + zmienne.reduce((s, p, k) => s + (wDol[k]! > 0 ? psi2 * p.w[j]! : 0), 0);
      let naj = 0;
      for (let j = nr * NA_PRZESLO; j <= (nr + 1) * NA_PRZESLO; j++) naj = Math.max(naj, Math.abs(zloz(j)));
      return naj * 1000;
    },
    As: (Mom: number, gora: boolean) => zbrojenie(b, u, Math.abs(Mom), gora ? dGora : d, gora),
    MRd: (gora: boolean) => nosnosc(b, u, gora),
  };
}

const pole2 = (b: Belka): number => b.bw * b.h + (b.polka ? (b.polka.bf - b.bw) * b.polka.hf : 0);
function bezwladnosc(b: Belka): number {
  const czesci = [{ b: b.bw, h: b.h, y: b.h / 2 }, ...(b.polka ? [{ b: b.polka.bf - b.bw, h: b.polka.hf, y: b.h - b.polka.hf / 2 }] : [])];
  const A = czesci.reduce((s, c) => s + c.b * c.h, 0);
  const yc = czesci.reduce((s, c) => s + c.b * c.h * c.y, 0) / A;
  return czesci.reduce((s, c) => s + (c.b * c.h ** 3) / 12 + c.b * c.h * (c.y - yc) ** 2, 0);
}

/** cm², pojedyncze zbrojenie. NaN, gdy przekrój wymagałby ściskanego. */
function zbrojenie(b: Belka, u: Ustawienia, M: number, d: number, gora: boolean): number {
  const fcd = (u.fck || b.fck) / u.gammaC;
  const polka = b.polka && !gora && !u.prostokat ? b.polka : null;
  const B = polka ? polka.bf : b.bw;
  let As = 0;
  let Mw = M * 1e6;
  let szer = B;
  if (polka && Mw > fcd * polka.bf * polka.hf * (d - polka.hf / 2)) {
    const F = fcd * (polka.bf - b.bw) * polka.hf;
    As = F / u.fyd;
    Mw -= F * (d - polka.hf / 2);
    szer = b.bw;
  }
  const mu = Mw / (fcd * szer * d * d);
  if (mu > 0.36) return NaN;
  const y = d * (1 - Math.sqrt(1 - 2 * mu));
  return (As + Mw / (u.fyd * (d - y / 2))) / 100;
}

/** kNm. Beton w 1500 paskach, równowaga przez połowienie. */
function nosnosc(b: Belka, u: Ustawienia, gora: boolean): number {
  const fcd = (u.fck || b.fck) / u.gammaC;
  const polka = b.polka && !u.prostokat ? b.polka : null;
  const szer = (t: number) => { const odGory = gora ? b.h - t : t; return polka && odGory < polka.hf ? polka.bf : b.bw; };
  const [r, s] = gora ? [b.gora, b.dol] : [b.dol, b.gora];
  const od = (fi: number) => b.c + u.dc + b.fiS + fi / 2;
  const prety = [{ t: b.h - od(r.fi), As: (r.n * Math.PI * r.fi ** 2) / 4 }, ...(u.sciskane ? [{ t: od(s.fi), As: (s.n * Math.PI * s.fi ** 2) / 4 }] : [])];
  const beton = (eps: number, t: number, x: number) => (u.blok ? (t < 0.8 * x ? fcd : 0) : eps >= 2e-3 ? fcd : fcd * (1 - (1 - eps / 2e-3) ** 2));
  const stan = (x: number) => {
    let [N, M] = [0, 0];
    const paski = 1500;
    for (let i = 0; i < paski; i++) {
      const t = ((i + 0.5) / paski) * x;
      const F = (beton(3.5e-3 * (1 - t / x), t, x) * szer(t) * x) / paski;
      N += F; M -= F * t;
    }
    for (const p of prety) {
      const eps = (3.5e-3 * (p.t - x)) / x;
      const sigma = Math.min(Math.max(2e5 * eps, -u.fyd), u.fyd) + (eps < 0 ? beton(-eps, p.t, x) : 0);
      N -= p.As * sigma; M += p.As * sigma * p.t;
    }
    return { N, M };
  };
  let [a, c] = [1, b.h];
  for (let i = 0; i < 50; i++) { const m = (a + c) / 2; if (stan(m).N > 0) c = m; else a = m; }
  return stan((a + c) / 2).M / 1e6;
}
