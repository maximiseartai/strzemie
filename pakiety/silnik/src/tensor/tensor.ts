export type Wektor3 = readonly [number, number, number];

export type Macierz3 = readonly [Wektor3, Wektor3, Wektor3];

export const SKLADOWE = ['11', '22', '33', '12', '13', '23'] as const;

export type Skladowa = (typeof SKLADOWE)[number];

export type Tensor = Readonly<Record<Skladowa, number>>;

export const OSIE = [0, 1, 2] as const;

export type Os = (typeof OSIE)[number];

const NA_MIEJSCU: readonly (readonly [Skladowa, Skladowa, Skladowa])[] = [['11', '12', '13'], ['12', '22', '23'], ['13', '23', '33']];

export const skladowa = (i: Os, j: Os): Skladowa => NA_MIEJSCU[i]![j]!;

const wKazdejOsi = <T>(f: (os: Os) => T): [T, T, T] => [f(0), f(1), f(2)];

export const macierzTensora = (t: Tensor): Macierz3 => wKazdejOsi((i) => wKazdejOsi((j) => t[skladowa(i, j)]));

export const zMacierzy = (m: Macierz3): Tensor => ({ 11: m[0][0], 22: m[1][1], 33: m[2][2], 12: (m[0][1] + m[1][0]) / 2, 13: (m[0][2] + m[2][0]) / 2, 23: (m[1][2] + m[2][1]) / 2 });

export const iloczynSkalarny = (a: Wektor3, b: Wektor3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export const iloczynWektorowy = (a: Wektor3, b: Wektor3): Wektor3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

export const dlugosc = (a: Wektor3): number => Math.hypot(...a);

const razyLiczba = (a: Wektor3, k: number): Wektor3 => [a[0] * k, a[1] * k, a[2] * k];

const razem = (...wektory: readonly Wektor3[]): Wektor3 => wKazdejOsi((i) => wektory.reduce((suma, w) => suma + w[i], 0));

export const razyWektor = (m: Macierz3, v: Wektor3): Wektor3 => wKazdejOsi((i) => iloczynSkalarny(m[i], v));

export const sredniaTensora = (t: Tensor): number => (t['11'] + t['22'] + t['33']) / 3;

export function aksjator(t: Tensor): Tensor {
  const srednia = sredniaTensora(t);

  return { 11: srednia, 22: srednia, 33: srednia, 12: 0, 13: 0, 23: 0 };
}

export function dewiator(t: Tensor): Tensor {
  const srednia = sredniaTensora(t);

  return { ...t, 11: t['11'] - srednia, 22: t['22'] - srednia, 33: t['33'] - srednia };
}

export interface Niezmienniki {
  I1: number;
  I2: number;
  I3: number;
  minory: Wektor3;
}

export function niezmienniki(t: Tensor): Niezmienniki {
  const minory: Wektor3 = [t['22'] * t['33'] - t['23'] ** 2, t['11'] * t['33'] - t['13'] ** 2, t['11'] * t['22'] - t['12'] ** 2];
  const [a, b, c] = macierzTensora(t);

  return { I1: t['11'] + t['22'] + t['33'], I2: minory[0] + minory[1] + minory[2], I3: iloczynSkalarny(a, iloczynWektorowy(b, c)), minory };
}

export interface Glowne {
  wartosci: Wektor3;
  kierunki: Macierz3;
}

const OBIEGOW_JACOBIEGO = 40;

const PARY_OSI = [[0, 1], [0, 2], [1, 2]] as const;

function doPrzekatnej(t: Tensor): Glowne {
  const A = macierzTensora(t).map((wiersz) => [...wiersz]);
  const V = OSIE.map((i) => OSIE.map((j) => Number(i === j)));

  for (let obieg = 0; obieg < OBIEGOW_JACOBIEGO; obieg++) {
    for (const [p, q] of PARY_OSI) {
      const poza = A[p]![q]!;

      if (poza === 0) continue;

      const theta = (A[q]![q]! - A[p]![p]!) / (2 * poza);
      const tg = (Math.sign(theta) || 1) / (Math.abs(theta) + Math.hypot(theta, 1));
      const c = 1 / Math.hypot(tg, 1);
      const s = tg * c;

      for (const k of OSIE) [A[k]![p], A[k]![q]] = [c * A[k]![p]! - s * A[k]![q]!, s * A[k]![p]! + c * A[k]![q]!];

      for (const k of OSIE) [A[p]![k], A[q]![k]] = [c * A[p]![k]! - s * A[q]![k]!, s * A[p]![k]! + c * A[q]![k]!];

      for (const k of OSIE) [V[k]![p], V[k]![q]] = [c * V[k]![p]! - s * V[k]![q]!, s * V[k]![p]! + c * V[k]![q]!];
    }
  }

  return { wartosci: wKazdejOsi((i) => A[i]![i]!), kierunki: wKazdejOsi((i) => wKazdejOsi((k) => V[k]![i]!)) };
}

function najwiekszaSkladowaDodatnia(v: Wektor3): Wektor3 {
  const najwieksza = v.reduce((a, b) => (Math.abs(b) > Math.abs(a) + 1e-9 ? b : a));

  return najwieksza < 0 ? razyLiczba(v, -1) : v;
}

export function glowne(t: Tensor): Glowne {
  const { wartosci, kierunki } = doPrzekatnej(t);
  const kolejno = OSIE.toSorted((i, j) => wartosci[j] - wartosci[i]);
  const [pierwszy, drugi] = [kierunki[kolejno[0]!], kierunki[kolejno[1]!]].map(najwiekszaSkladowaDodatnia);

  return { wartosci: wKazdejOsi((i) => wartosci[kolejno[i]!]), kierunki: [pierwszy!, drugi!, iloczynWektorowy(pierwszy!, drugi!)] };
}

export interface RozwiazanieTrygonometryczne {
  J2: number;
  J3: number;
  promien: number;
  katStopnie: number;
}

export function rozwiazanieTrygonometryczne(t: Tensor): RozwiazanieTrygonometryczne {
  const { I2, I3 } = niezmienniki(dewiator(t));
  const J2 = Math.max(-I2, 0);
  const promien = 2 * Math.sqrt(J2 / 3);
  const cos3 = J2 === 0 ? 1 : (3 * Math.sqrt(3) * I3) / (2 * J2 ** 1.5);

  return { J2, J3: I3, promien, katStopnie: (Math.acos(Math.min(Math.max(cos3, -1), 1)) * 60) / Math.PI };
}

export const hipotezaHubera = (t: Tensor): number =>
  Math.sqrt(((t['11'] - t['22']) ** 2 + (t['22'] - t['33']) ** 2 + (t['33'] - t['11']) ** 2 + 6 * (t['12'] ** 2 + t['23'] ** 2 + t['13'] ** 2)) / 2);

export function hipotezaTreski(t: Tensor): number {
  const [najwieksze, , najmniejsze] = glowne(t).wartosci;

  return najwieksze - najmniejsze;
}

export interface KoloMohra {
  srodek: number;
  promien: number;
}

const koloMiedzy = (a: number, b: number): KoloMohra => ({ srodek: (a + b) / 2, promien: (a - b) / 2 });

export const kolaMohra = ([s1, s2, s3]: Wektor3): [KoloMohra, KoloMohra, KoloMohra] => [koloMiedzy(s1, s3), koloMiedzy(s1, s2), koloMiedzy(s2, s3)];

export interface NaPlaszczyznie {
  normalna: Wektor3;
  wektor: Wektor3;
  sigma: number;
  tau: number;
  kierunekTau: Wektor3;
}

export function naPlaszczyznie(t: Tensor, normalna: Wektor3): NaPlaszczyznie | null {
  const L = dlugosc(normalna);

  if (!(L > 0)) return null;

  const n = razyLiczba(normalna, 1 / L);
  const wektor = razyWektor(macierzTensora(t), n);
  const sigma = iloczynSkalarny(wektor, n);
  const styczny = razem(wektor, razyLiczba(n, -sigma));

  return { normalna: n, wektor, sigma, tau: dlugosc(styczny), kierunekTau: styczny };
}

export const wOsiach = (t: Tensor, osie: Macierz3): Tensor => {
  const M = macierzTensora(t);

  return zMacierzy(wKazdejOsi((i) => wKazdejOsi((j) => iloczynSkalarny(osie[i], razyWektor(M, osie[j])))));
};

export interface Material3D {
  EMPa: number;
  nu: number;
}

export const modulScinaniaMPa = ({ EMPa, nu }: Material3D): number => EMPa / (2 * (1 + nu));

export function odksztalceniaZNaprezen(sigmaMPa: Tensor, material: Material3D): Tensor {
  const { EMPa, nu } = material;
  const G2 = 2 * modulScinaniaMPa(material);
  const suma = sigmaMPa['11'] + sigmaMPa['22'] + sigmaMPa['33'];
  const liniowe = (v: number) => (v - nu * (suma - v)) / EMPa;

  return { 11: liniowe(sigmaMPa['11']), 22: liniowe(sigmaMPa['22']), 33: liniowe(sigmaMPa['33']), 12: sigmaMPa['12'] / G2, 13: sigmaMPa['13'] / G2, 23: sigmaMPa['23'] / G2 };
}

export function naprezeniaZOdksztalcen(eps: Tensor, material: Material3D): Tensor {
  const { EMPa, nu } = material;
  const G2 = 2 * modulScinaniaMPa(material);
  const objetosciowe = ((eps['11'] + eps['22'] + eps['33']) * nu * EMPa) / ((1 + nu) * (1 - 2 * nu));

  return { 11: G2 * eps['11'] + objetosciowe, 22: G2 * eps['22'] + objetosciowe, 33: G2 * eps['33'] + objetosciowe, 12: G2 * eps['12'], 13: G2 * eps['13'], 23: G2 * eps['23'] };
}

export const OSIE_UKLADU: Macierz3 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

export function obroc(v: Wektor3, os: Wektor3, kat: number): Wektor3 {
  const [c, s] = [Math.cos(kat), Math.sin(kat)];

  return razem(razyLiczba(v, c), razyLiczba(iloczynWektorowy(os, v), s), razyLiczba(os, iloczynSkalarny(os, v) * (1 - c)));
}

export const obroconeOsie = (osie: Macierz3, os: Wektor3, kat: number): Macierz3 => [obroc(osie[0], os, kat), obroc(osie[1], os, kat), obroc(osie[2], os, kat)];

interface ObrotWokolOsi {
  os: Wektor3;
  kat: number;
}

function osIKat(od: Macierz3, dokad: Macierz3): ObrotWokolOsi {
  const przejscie = wKazdejOsi((i) => wKazdejOsi((j) => OSIE.reduce<number>((suma, k) => suma + dokad[k][i] * od[k][j], 0)));
  const slad = przejscie[0]![0]! + przejscie[1]![1]! + przejscie[2]![2]!;
  const kat = Math.acos(Math.min(Math.max((slad - 1) / 2, -1), 1));
  const skosna: Wektor3 = [przejscie[2]![1]! - przejscie[1]![2]!, przejscie[0]![2]! - przejscie[2]![0]!, przejscie[1]![0]! - przejscie[0]![1]!];

  if (dlugosc(skosna) > 1e-6) return { os: razyLiczba(skosna, 1 / dlugosc(skosna)), kat };

  if (kat < 1) return { os: [0, 0, 1], kat: 0 };

  const kolumna = OSIE.map((j) => wKazdejOsi((i) => (przejscie[i]![j]! + Number(i === j)) / 2)).reduce((a, b) => (dlugosc(b) > dlugosc(a) ? b : a));

  return { os: razyLiczba(kolumna, 1 / dlugosc(kolumna)), kat: Math.PI };
}

export function osiePomiedzy(od: Macierz3, dokad: Macierz3, udzial: number): Macierz3 {
  const { os, kat } = osIKat(od, dokad);

  return obroconeOsie(od, os, kat * udzial);
}

const ZNAKI = [1, -1] as const;

export function najblizszeOsieGlowne(t: Tensor, osie: Macierz3): Macierz3 {
  const { kierunki } = glowne(t);
  let [najblizsze, zgodnosc] = [kierunki, -Infinity];

  for (const i of OSIE) {
    for (const j of OSIE) {
      if (i === j) continue;

      for (const a of ZNAKI) {
        for (const b of ZNAKI) {
          const [x, y] = [razyLiczba(kierunki[i], a), razyLiczba(kierunki[j], b)];
          const kandydat: Macierz3 = [x, y, iloczynWektorowy(x, y)];
          const teraz = OSIE.reduce<number>((suma, k) => suma + iloczynSkalarny(kandydat[k], osie[k]), 0);

          if (teraz > zgodnosc + 1e-9) [najblizsze, zgodnosc] = [kandydat, teraz];
        }
      }
    }
  }

  return najblizsze;
}

export interface CzysteScinanie {
  osie: readonly [Os, Os];
  tau: number;
}

export function dwaCzysteScinania(t: Tensor): [CzysteScinanie, CzysteScinanie] {
  const { wartosci: [najwieksze, , najmniejsze] } = glowne(t);
  const srednia = sredniaTensora(t);

  return [{ osie: [0, 1], tau: najwieksze - srednia }, { osie: [2, 1], tau: najmniejsze - srednia }];
}
