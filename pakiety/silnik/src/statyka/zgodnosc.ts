/**
 * Zgodność przemieszczeń. Niewiadomymi są momenty na końcach przęseł, których nie wyznacza sama równowaga:
 * nad podporami pośrednimi i w utwierdzeniach. Warunek w każdej niewiadomej to wspólny obrót obu przęseł
 * (przegub) albo obrót zerowy (utwierdzenie), więc macierz jest trójprzekątniowa i rozkładamy ją raz.
 *
 * Klasyczny MES z węzłem w każdej stacji traci na uwarunkowaniu macierzy 8 do 9 cyfr przy 160 elementach.
 * Tu sztywność wchodzi tylko do kilku niewiadomych, a całki po stacjach są dokładne dla stałego EI.
 *
 * Wewnątrz modułu: ugięcie w m, obrót w' dodatni w dół w prawo, krzywizna w'' = -kappa.
 */
import type { Tablica } from '../wyniki.ts';
import type { Odcinek, Podzial } from './uklad.ts';

export interface Zgodnosc {
  podzial: Podzial;
  x: Tablica;
  /** 1/EI w stacjach, 1/(kNm²). */
  podatnosc: Tablica;
  /** Dla odcinka `k` od `4k`: obroty lewego i prawego końca przęsła od jednostkowych momentów na lewym i prawym końcu. */
  F: Float64Array;
  /** Numer niewiadomej na lewym (`2k`) i prawym (`2k + 1`) końcu odcinka `k`, -1 gdy moment wynika z równowagi. */
  niewiadoma: Int16Array;
  /** Rozkład macierzy: przekątna, nad przekątną, mnożniki pod przekątną. */
  d: Float64Array;
  g: Float64Array;
  m: Float64Array;
  bufor: { prawaStrona: Float64Array; koniec: Float64Array; obrot: Float64Array; w: Tablica };
}

export interface Krzywizny {
  /** Momenty (kNm); na wejściu część z równowagi, na wyjściu pełne. */
  M: Tablica;
  V: Tablica;
  qa: Tablica;
  qb: Tablica;
  /** Krzywizna wymuszona, stała na belce, 1/m. */
  wymuszona: number;
  /** Znane momenty na końcach odcinków, układ jak `niewiadoma`. */
  momentyKoncow: Float64Array;
  /** Przemieszczenia węzłów w dół, m. */
  osiadania: Float64Array;
}

export function przygotujZgodnosc(podzial: Podzial, x: Tablica, podatnosc: Tablica): Zgodnosc {
  const { odcinki, wezly } = podzial;
  const n = x.length;
  const niewiadoma = new Int16Array(2 * odcinki.length).fill(-1);
  let ile = 0;
  odcinki.forEach((o, k) => {
    if (o.rodzaj !== 'przeslo') return;
    const wspolnyZPoprzednim = wezly[k]!.rodzaj === 'przegub' && odcinki[k - 1]?.rodzaj === 'przeslo';
    if (wspolnyZPoprzednim) niewiadoma[2 * k] = niewiadoma[2 * k - 1]!;
    else if (wezly[k]!.rodzaj === 'utwierdzenie') niewiadoma[2 * k] = ile++;
    if (wezly[k + 1]!.rodzaj === 'utwierdzenie' || odcinki[k + 1]?.rodzaj === 'przeslo') niewiadoma[2 * k + 1] = ile++;
  });

  const z: Zgodnosc = {
    podzial, x, podatnosc, niewiadoma,
    F: new Float64Array(4 * odcinki.length),
    d: new Float64Array(ile), g: new Float64Array(ile), m: new Float64Array(ile),
    bufor: {
      prawaStrona: new Float64Array(ile), koniec: new Float64Array(2),
      obrot: new Float64Array(wezly.length), w: new Float64Array(n),
    },
  };
  const zera = new Float64Array(n);
  const ksztalt = new Float64Array(n);
  odcinki.forEach((o, k) => {
    if (o.rodzaj !== 'przeslo') return;
    for (const strona of [0, 1]) {
      for (let i = o.od; i <= o.do; i++) {
        const s = (x[i]! - x[o.od]!) / o.dlugosc;
        ksztalt[i] = strona === 0 ? 1 - s : s;
      }
      calkujOdcinek(z, o, ksztalt, zera, zera, 0, z.bufor.w);
      const obrotLewy = -z.bufor.koniec[1]! / o.dlugosc;
      z.F[4 * k + strona] = obrotLewy;
      z.F[4 * k + 2 + strona] = -z.bufor.koniec[0]! - obrotLewy;
    }
    const lewa = niewiadoma[2 * k]!;
    const prawa = niewiadoma[2 * k + 1]!;
    if (lewa >= 0) z.d[lewa]! += z.F[4 * k]!;
    if (prawa >= 0) z.d[prawa]! += z.F[4 * k + 3]!;
    if (lewa >= 0 && prawa >= 0) {
      z.g[lewa] = z.F[4 * k + 1]!;
      z.m[prawa] = z.F[4 * k + 2]!;
    }
  });
  for (let u = 1; u < ile; u++) {
    z.m[u]! /= z.d[u - 1]!;
    z.d[u]! -= z.m[u]! * z.g[u - 1]!;
  }
  return z;
}

/** Wyznacza brakujące momenty, dopisuje ich udział do `M` i `V` i zapisuje ugięcie (m) do `w`. */
export function uzgodnij(z: Zgodnosc, p: Krzywizny, w: Tablica): void {
  const { podzial: { odcinki, wezly }, x, F, niewiadoma, d, g, m } = z;
  const { prawaStrona: X, koniec, obrot } = z.bufor;
  const { M, V, qa, qb, momentyKoncow: znane, osiadania, wymuszona } = p;

  X.fill(0);
  for (let k = 0; k < odcinki.length; k++) {
    const o = odcinki[k]!;
    const lewa = niewiadoma[2 * k]!;
    const prawa = niewiadoma[2 * k + 1]!;
    if (lewa < 0 && prawa < 0) continue;
    calkujOdcinek(z, o, M, qa, qb, wymuszona, w);
    const cieciwa = (osiadania[k + 1]! - osiadania[k]!) / o.dlugosc;
    const obrotLewy = -koniec[1]! / o.dlugosc;
    const obrotPrawy = -koniec[0]! - obrotLewy;
    const A = znane[2 * k]!;
    const B = znane[2 * k + 1]!;
    if (lewa >= 0) X[lewa]! -= obrotLewy + cieciwa + F[4 * k]! * A + F[4 * k + 1]! * B;
    if (prawa >= 0) X[prawa]! -= obrotPrawy - cieciwa + F[4 * k + 2]! * A + F[4 * k + 3]! * B;
  }
  for (let u = 1; u < X.length; u++) X[u]! -= m[u]! * X[u - 1]!;
  for (let u = X.length - 1; u >= 0; u--) X[u] = (X[u]! - (g[u]! * (X[u + 1] ?? 0))) / d[u]!;

  for (let k = 0; k < odcinki.length; k++) {
    const o = odcinki[k]!;
    if (o.rodzaj !== 'przeslo') continue;
    const A = znane[2 * k]! + (X[niewiadoma[2 * k]!] ?? 0);
    const B = znane[2 * k + 1]! + (X[niewiadoma[2 * k + 1]!] ?? 0);
    if (A !== 0 || B !== 0) {
      const dV = (B - A) / o.dlugosc;
      const x0 = x[o.od]!;
      for (let i = o.od; i < o.do; i++) {
        M[i]! += A + dV * (x[i]! - x0);
        V[i]! += dV;
      }
      M[o.do]! += B;
      V[o.do]! += dV;
    }
    calkujOdcinek(z, o, M, qa, qb, wymuszona, w);
    const obrotLewy = (osiadania[k + 1]! - osiadania[k]! - koniec[1]!) / o.dlugosc;
    obrot[k] = obrotLewy;
    obrot[k + 1] = obrotLewy + koniec[0]!;
    przesunSztywno(z, o, w, osiadania[k]!, obrotLewy);
    w[o.do] = osiadania[k + 1]!;
  }

  for (let k = 0; k < odcinki.length; k++) {
    const o = odcinki[k]!;
    if (o.rodzaj === 'przeslo') continue;
    calkujOdcinek(z, o, M, qa, qb, wymuszona, w);
    const podpora = o.rodzaj === 'wspornikLewy' ? k + 1 : k;
    const obrotPodpory = wezly[podpora]!.rodzaj === 'utwierdzenie' ? 0 : obrot[podpora]!;
    if (o.rodzaj === 'wspornikPrawy') {
      przesunSztywno(z, o, w, osiadania[podpora]!, obrotPodpory);
    } else {
      const obrotKonca = obrotPodpory - koniec[0]!;
      przesunSztywno(z, o, w, osiadania[podpora]! - koniec[1]! - obrotKonca * o.dlugosc, obrotKonca);
      w[o.do] = osiadania[podpora]!;
    }
  }
}

/**
 * Całkuje krzywiznę od lewego końca odcinka przy zerowym ugięciu i obrocie na początku.
 * Obrót i ugięcie końca trafiają do `bufor.koniec`. Krzywizna między stacjami jest liniowa, a wybrzuszenie
 * momentu od obciążenia liniowego na elemencie dochodzi z wzoru zamkniętego.
 */
function calkujOdcinek(z: Zgodnosc, o: Odcinek, M: Tablica, qa: Tablica, qb: Tablica, wymuszona: number, w: Tablica): void {
  const { x, podatnosc: f } = z;
  let obrot = 0;
  let ugiecie = 0;
  let xa = x[o.od]!;
  let fa = f[o.od]!;
  let ka = M[o.od]! * fa + wymuszona;
  w[o.od] = 0;
  for (let i = o.od; i < o.do; i++) {
    const xb = x[i + 1]!;
    const fb = f[i + 1]!;
    const kb = M[i + 1]! * fb + wymuszona;
    const h = xb - xa;
    const wybrzuszenie = (h * h * (fa + fb)) / 2;
    ugiecie += h * (obrot - h * ((2 * ka + kb) / 6 + (wybrzuszenie * (8 * qa[i]! + 7 * qb[i]!)) / 360));
    obrot -= h * ((ka + kb) / 2 + (wybrzuszenie * (qa[i]! + qb[i]!)) / 24);
    w[i + 1] = ugiecie;
    xa = xb;
    fa = fb;
    ka = kb;
  }
  z.bufor.koniec[0] = obrot;
  z.bufor.koniec[1] = ugiecie;
}

function przesunSztywno(z: Zgodnosc, o: Odcinek, w: Tablica, w0: number, obrot: number): void {
  const x0 = z.x[o.od]!;
  for (let i = o.od; i <= o.do; i++) w[i]! += w0 + obrot * (z.x[i]! - x0);
}
