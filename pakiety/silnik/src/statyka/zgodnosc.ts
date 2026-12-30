/**
 * Zgodność przemieszczeń. Niewiadomymi są momenty na końcach przęseł, których nie wyznacza sama równowaga:
 * nad podporami pośrednimi i w utwierdzeniach. Warunek w każdej niewiadomej to wspólny obrót obu przęseł
 * (przegub) albo obrót zerowy (utwierdzenie), więc macierz jest trójprzekątniowa i rozkładamy ją raz.
 *
 * Klasyczny MES z węzłem w każdej stacji traci na uwarunkowaniu macierzy 8 do 9 cyfr przy 160 elementach.
 * Tu sztywność wchodzi tylko do kilku niewiadomych, a całki po stacjach są dokładne dla stałego EI.
 *
 * Belka z przegubami, łyżwami albo sprężynami nie mieści się w tym schemacie i idzie do `ogolny.ts`.
 *
 * Wewnątrz modułu: ugięcie w m, obrót w' dodatni w dół w prawo, krzywizna w'' = -kappa.
 */
import type { Tablica } from '../wyniki.ts';
import { calkujOdcinek, podatnoscKoncow, przesunSztywno, type Os } from './calkowanie.ts';
import { przygotujOgolny, stanyWlasne, uzgodnijOgolnie, type UkladOgolny } from './ogolny.ts';
import type { Podzial } from './uklad.ts';

export type Zgodnosc = Zwykla | (UkladOgolny & { nadliczbowe: number });

interface Zwykla extends Os {
  podzial: Podzial;
  /** Tyle momentów nie wynika z samej równowagi. */
  nadliczbowe: number;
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
  /** Siły i momenty przyłożone dokładnie w węzłach. Zwykła belka ma je już w reakcjach i w `momentyKoncow`. Brak = zera. */
  silaWezla?: Tablica;
  momentWezla?: Tablica;
  /** Wymuszony obrót podpór, rad. Brak = zera. */
  obroty?: Float64Array;
  /** O ile przesuwa się koniec każdego odcinka względem początku ponad to, co wynika z wygięcia, m, np. od ścinania. Tylko układ ogólny. */
  przesuniecia?: Float64Array;
}

export function przygotujZgodnosc(podzial: Podzial, x: Tablica, podatnosc: Tablica): Zgodnosc {
  if (podzial.ogolny) return { ...przygotujOgolny(podzial, { x, podatnosc }), nadliczbowe: stanyWlasne(podzial).length };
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

  const z: Zwykla = {
    podzial, x, podatnosc, niewiadoma, nadliczbowe: ile,
    F: new Float64Array(4 * odcinki.length),
    d: new Float64Array(ile), g: new Float64Array(ile), m: new Float64Array(ile),
    bufor: {
      prawaStrona: new Float64Array(ile), koniec: new Float64Array(2),
      obrot: new Float64Array(wezly.length), w: new Float64Array(n),
    },
  };
  const robocze = { ksztalt: new Float64Array(n), zera: new Float64Array(n), w: z.bufor.w, koniec: z.bufor.koniec };
  odcinki.forEach((o, k) => {
    if (o.rodzaj !== 'przeslo') return;
    podatnoscKoncow(z, o, z.F, 4 * k, robocze);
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
  if ('rozklad' in z) {
    uzgodnijOgolnie(z, p, w);
    return;
  }
  const { podzial: { odcinki, wezly }, x, F, niewiadoma, d, g, m } = z;
  const { prawaStrona: X, koniec, obrot } = z.bufor;
  const { M, V, qa, qb, momentyKoncow: znane, osiadania, wymuszona } = p;

  X.fill(0);
  for (let k = 0; k < odcinki.length; k++) {
    const o = odcinki[k]!;
    const lewa = niewiadoma[2 * k]!;
    const prawa = niewiadoma[2 * k + 1]!;
    if (lewa < 0 && prawa < 0) continue;
    calkujOdcinek(z, o, M, qa, qb, wymuszona, w, koniec);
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
    calkujOdcinek(z, o, M, qa, qb, wymuszona, w, koniec);
    const obrotLewy = (osiadania[k + 1]! - osiadania[k]! - koniec[1]!) / o.dlugosc;
    obrot[k] = obrotLewy;
    obrot[k + 1] = obrotLewy + koniec[0]!;
    przesunSztywno(x, o, w, osiadania[k]!, obrotLewy);
    w[o.do] = osiadania[k + 1]!;
  }

  for (let k = 0; k < odcinki.length; k++) {
    const o = odcinki[k]!;
    if (o.rodzaj === 'przeslo') continue;
    calkujOdcinek(z, o, M, qa, qb, wymuszona, w, koniec);
    const podpora = o.rodzaj === 'wspornikLewy' ? k + 1 : k;
    const obrotPodpory = wezly[podpora]!.rodzaj === 'utwierdzenie' ? 0 : obrot[podpora]!;
    if (o.rodzaj === 'wspornikPrawy') {
      przesunSztywno(x, o, w, osiadania[podpora]!, obrotPodpory);
    } else {
      const obrotKonca = obrotPodpory - koniec[0]!;
      przesunSztywno(x, o, w, osiadania[podpora]! - koniec[1]! - obrotKonca * o.dlugosc, obrotKonca);
      w[o.do] = osiadania[podpora]!;
    }
  }
}
