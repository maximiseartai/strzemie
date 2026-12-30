/**
 * Pola belki w tablicy, którą czyta shader. Wiersz tablicy to jedna czwórka wielkości, kolumna to miejsce na belce.
 * Zmiana obciążenia przepisuje tylko tę tablicę, geometria zostaje.
 *
 *   0  ugięcie m, pochylenie osi, wartość mapy przekroju (0 do 1), pole zarysowania 0 lub 1
 *   1  σ betonu na górze, σ betonu na dole, wysokość zera naprężeń od spodu m (-1 = rozkład liniowy), σ strzemion
 *   2  szerokość rysy względem granicy, faza rys, zasięg rys m (ujemny = od góry), pochylenie od ścinania
 *   3  pochylenie od skręcania
 *   4+ σ grup prętów, po cztery w wierszu
 */
import type { Model, PolaStanu, Tablica } from '@strzemie/silnik';

export const KOLUMNY = 512;
export const WIERSZ_GRUP = 4;
export const WIERSZE = WIERSZ_GRUP + 6;

const odcinek = (v: number, a: number, b: number) => {
  const t = Math.min(Math.max((v - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
};

/** Brak wartości po jednej stronie, na przykład na końcu pręta, nie psuje wartości po drugiej. */
const miedzy = (a: number, b: number, t: number) =>
  Number.isNaN(a) ? b : Number.isNaN(b) ? a : a === b ? a : a + (b - a) * t;

/** Wartość pola stacyjnego w dowolnym miejscu belki. */
export function wPunkcie(stacje: Tablica, pole: ArrayLike<number>, x: number): number {
  let a = 0;
  let b = stacje.length - 1;
  while (b - a > 1) {
    const s = (a + b) >> 1;
    if (stacje[s]! <= x) a = s;
    else b = s;
  }
  const dl = stacje[b]! - stacje[a]!;
  return miedzy(pole[a]!, pole[b]!, dl > 0 ? Math.min(Math.max((x - stacje[a]!) / dl, 0), 1) : 1);
}

/** Ta sama interpolacja, której używa shader. */
export function probka(dane: Float32Array, L: number, wiersz: number, kanal: number, x: number): number {
  const u = Math.min(Math.max(x / L, 0), 1) * (KOLUMNY - 1);
  const i = Math.min(Math.floor(u), KOLUMNY - 2);
  const o = (wiersz * KOLUMNY + i) * 4 + kanal;
  return dane[o]! + (dane[o + 4]! - dane[o]!) * (u - i);
}

/** Tablica dla shadera. `mapa` to wartość mapy przekroju podzielona przez jej granicę. */
export function utworzPola(model: Model, pola: PolaStanu, mapa: Tablica | null): Float32Array<ArrayBuffer> {
  const dane = new Float32Array(KOLUMNY * WIERSZE * 4);
  const { x: stacje, geometria, projekt } = model;
  const L = projekt.belka.dlugosc;
  const h = geometria.h / 1000;
  const dx = L / (KOLUMNY - 1);
  const ustaw = (wiersz: number, kanal: number, i: number, v: number) => {
    // Nieskończone wytężenie ma być po prostu czerwone, a brak danych bez koloru.
    dane[(wiersz * KOLUMNY + i) * 4 + kanal] = Number.isNaN(v) ? 0 : Math.min(Math.max(v, -1e6), 1e6);
  };

  const lewa = new Uint16Array(KOLUMNY);
  const udzial = new Float32Array(KOLUMNY);
  for (let i = 0, a = 0; i < KOLUMNY; i++) {
    const x = Math.min(i * dx, L);
    while (a < stacje.length - 2 && stacje[a + 1]! <= x) a++;
    const dl = stacje[a + 1]! - stacje[a]!;
    lewa[i] = a;
    udzial[i] = dl > 0 ? Math.min((x - stacje[a]!) / dl, 1) : 1;
  }
  const przepisz = (wiersz: number, kanal: number, pole: ArrayLike<number>, mnoznik = 1) => {
    for (let i = 0; i < KOLUMNY; i++) {
      const a = lewa[i]!;
      ustaw(wiersz, kanal, i, miedzy(pole[a]!, pole[a + 1]!, udzial[i]!) * mnoznik);
    }
  };
  const czytaj = (wiersz: number, kanal: number, i: number) => dane[(wiersz * KOLUMNY + i) * 4 + kanal]!;

  // Belka bez skończonego ugięcia zostaje prosta, a dymek pokazuje kreskę zamiast liczby.
  przepisz(0, 0, pola.ugiecie.map((v) => (Number.isFinite(v) ? v : 0)), 1e-3);
  for (let i = 0; i < KOLUMNY; i++) {
    const a = Math.max(i - 1, 0);
    const b = Math.min(i + 1, KOLUMNY - 1);
    ustaw(0, 1, i, (czytaj(0, 0, b) - czytaj(0, 0, a)) / ((b - a) * dx));
  }
  if (mapa) przepisz(0, 2, mapa);
  przepisz(0, 3, pola.zarysowany);
  przepisz(1, 0, pola.sigmaBetonuGora);
  przepisz(1, 1, pola.sigmaBetonuDol);
  przepisz(1, 3, pola.sigmaStrzemion);
  przepisz(2, 0, pola.rysa, 1 / projekt.parametry.wMax);
  pola.sigmaPretow.forEach((sigma, g) => przepisz(WIERSZ_GRUP + (g >> 2), g & 3, sigma));

  zapiszRozkladIRysy(model, pola, h, dx, { lewa, udzial, czytaj, ustaw });
  return dane;
}

interface Dostep {
  lewa: Uint16Array;
  udzial: Float32Array;
  czytaj: (wiersz: number, kanal: number, i: number) => number;
  ustaw: (wiersz: number, kanal: number, i: number, v: number) => void;
}

function zapiszRozkladIRysy(model: Model, pola: PolaStanu, h: number, dx: number, { lewa, udzial, czytaj, ustaw }: Dostep): void {
  const { geometria } = model;
  const pas = Math.max(1, Math.round(h / dx));
  const odV = new Float32Array(KOLUMNY);
  const odT = new Float32Array(KOLUMNY);
  const pole = (t: Tablica, i: number) => miedzy(t[lewa[i]!]!, t[lewa[i]! + 1]!, udzial[i]!);
  // Naprężenie styczne od skręcania w ściance zastępczej. Służy tylko do decyzji, czy rysa jest spiralą.
  const tef = geometria.A / geometria.u;
  const oporSkrecania = (2 * (geometria.bw - tef) * (geometria.h - tef) * tef * model.beton.fctm) / 1e6;

  let faza = 0;
  let najM = 0;
  let fazaNajM = 0;
  for (let i = 0; i < KOLUMNY; i++) {
    const M = pole(pola.sily.M, i);
    const V = pole(pola.sily.V, i);
    const T = pole(pola.sily.T, i);
    const zarysowany = czytaj(0, 3, i) > 0.5;
    const xc = zarysowany ? strefaSciskana(model, pola, lewa[i]!, h) : 0;
    const dolRozciagany = M >= 0;
    ustaw(1, 2, i, zarysowany ? (dolRozciagany ? h - xc : xc) : -1);
    ustaw(2, 2, i, (dolRozciagany ? 1 : -1) * (h - xc));

    const rozstaw = pole(pola.rozstawRys, i) / 1000;
    if (zarysowany && rozstaw > 0) faza += dx / rozstaw;
    ustaw(2, 1, i, faza);
    if (Math.abs(M) > najM) {
      najM = Math.abs(M);
      fazaNajM = faza;
    }
    odV[i] = V === 0 ? 0 : Math.sign(V) * (1 - odcinek(Math.abs(M) / (Math.abs(V) * h), 1, 3));
    odT[i] = Math.sign(T) * odcinek(Math.abs(T) / oporSkrecania, 0.12, 0.45);
  }
  // Środkowa rysa stoi w miejscu największego momentu, więc przy zmianie obciążenia rysy przybywają na brzegach, a nie płyną.
  for (let i = 0; i < KOLUMNY; i++) ustaw(2, 1, i, czytaj(2, 1, i) - fazaNajM + 0.5);
  // Skok pochylenia pod siłą dałby rysy przecinające się nawzajem.
  wygladz(odV, pas, (i, v) => ustaw(2, 3, i, v));
  wygladz(odT, pas, (i, v) => ustaw(3, 0, i, v));
}

/**
 * Wysokość strefy ściskanej z równowagi sił w przekroju: trójkąt naprężeń w betonie równoważy pręty.
 * `PolaStanu` nie podaje położenia osi obojętnej, a na powierzchni cięcia i tak widać dokładny rozkład.
 */
function strefaSciskana(model: Model, pola: PolaStanu, i: number, h: number): number {
  const { pasma } = model.geometria;
  const gora = pola.sigmaBetonuGora[i]!;
  const dol = pola.sigmaBetonuDol[i]!;
  const sigma = Math.min(gora, dol);
  if (!(sigma < 0)) return 0.2 * h;
  const b = (gora <= dol ? pasma.at(-1)! : pasma[0]!).b;
  let N = 0;
  model.prety.forEach((grupa, g) => {
    const s = pola.sigmaPretow[g]?.[i] ?? 0;
    if (!Number.isNaN(s)) for (const p of grupa) N += p.As * s;
  });
  return Math.min(Math.max((2 * N) / (-sigma * b) / 1000, 0.08 * h), 0.9 * h);
}

function wygladz(t: Float32Array, promien: number, zapisz: (i: number, v: number) => void): void {
  let suma = 0;
  let ile = 0;
  for (let i = -promien; i < t.length; i++) {
    if (i + promien < t.length) { suma += t[i + promien]!; ile++; }
    if (i - promien - 1 >= 0) { suma -= t[i - promien - 1]!; ile--; }
    if (i >= 0) zapisz(i, suma / ile);
  }
}
