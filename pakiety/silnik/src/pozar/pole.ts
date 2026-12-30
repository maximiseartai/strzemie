/**
 * Pole temperatury w przekroju belki podczas pożaru ISO 834.
 *
 * Przekrój dzielimy na komórki i liczymy, ile ciepła przechodzi między sąsiednimi węzłami. Trzy pomysły:
 * - stan węzła to ciepło w m³ betonu, a nie temperatura, więc szczyt od parującej wody nie ucieknie między krokami,
 * - przewodzenie liczymy na Φ = ∫λ dT, więc strumień między węzłami to g·(Φ_j - Φ_i), a g zależy tylko od wymiarów,
 * - węzły leżą na powierzchni, więc od razu znamy jej temperaturę.
 *
 * Zbrojenie pomijamy, 4.3.2(4): pręt ma temperaturę betonu w swojej osi. Pole nie zależy od obciążenia ani od prętów,
 * dlatego raz policzone zostaje w pamięci dla tego samego przekroju i tych samych warunków.
 */
import type { Geometria } from '../przekroj/geometria.ts';
import type { Tablica } from '../wyniki.ts';
import { cieploWlasciwe, gestosc, iso834, przewodnosc } from './materialy.ts';
import type { UstawieniaPozaru } from './ustawienia.ts';

/** Co ile minut zapisujemy obraz i ile ich jest poza stanem początkowym. */
export const KROK_KLATKI = 5;
export const LICZBA_KLATEK = 48;
export const CZAS_MAX = KROK_KLATKI * LICZBA_KLATEK;

export type WarunkiPozaru = Pick<UstawieniaPozaru, 'strony' | 'wilgotnosc' | 'oslona'>;

export interface PoleTemperatury {
  /** Linie siatki w poprzek belki, mm. W przekroju symetrycznym tylko połowa, od osi do prawego boku. */
  z: Tablica;
  /** Linie siatki od spodu do góry, mm. Osłona pod belką ma y ujemne. */
  y: Tablica;
  symetryczne: boolean;
  /** Minuty: 0, 5, ... 240. */
  czasy: Tablica;
  /**
   * °C, klatka po klatce, w klatce wiersz po wierszu od spodu: `T[(klatka·y.length + j)·z.length + i]`. NaN poza betonem.
   * Szeroka półka kończy się w siatce 150 mm od środnika. Dalej temperatura jest taka jak w ostatniej kolumnie.
   */
  T: Float32Array;
  /** Ile milimetrów szerokości nośnego betonu reprezentuje komórka, `(j·(z.length - 1) + i)`. 0 = pusto albo osłona. */
  szerokosci: Tablica;
  /** Ciepło, które beton w siatce pochłonął do danej chwili, MJ na metr belki. */
  cieplo: Tablica;
}

/** Jedna chwila pola, gotowa jako tekstura. To widok, nie kopia. */
export function klatkaPola({ z, y, T }: PoleTemperatury, klatka: number): Float32Array {
  const n = z.length * y.length;
  return T.subarray(klatka * n, (klatka + 1) * n);
}

// --- Kształt ---

/** Prostokąt betonu. Przekrój to ich suma, a puste miejsce otoczone betonem z czterech stron to otwór skrzynki. */
export interface Prostokat {
  y0: number;
  y1: number;
  z0: number;
  z1: number;
}

/** Kawałki przekroju jako prostokąty siatki. */
export function obrysPrzekroju({ kawalki }: Pick<Geometria, 'kawalki'>): Prostokat[] {
  return kawalki.flatMap(({ y0, y1, dol, gora }) => {
    // Pochyły bok zamieniamy na schodki nie szersze niż komórka. Jest ich nieparzyście, żeby w połowie wysokości
    // był środek schodka, a nie jego naroże, bo tam mierzymy głębokość izotermy.
    const n = Math.ceil(Math.max(Math.abs(gora.od - dol.od), Math.abs(gora.do - dol.do)) / KROK_SIATKI) | 1;
    const pomiedzy = (a: number, b: number, i: number) => a + ((b - a) * i) / n;
    return Array.from({ length: n }, (_, i) => ({
      y0: pomiedzy(y0, y1, i), y1: pomiedzy(y0, y1, i + 1),
      z0: pomiedzy(dol.od, gora.od, i + 0.5), z1: pomiedzy(dol.do, gora.do, i + 0.5),
    }));
  });
}

const KROK_SIATKI = 10;
/** Dalej od środnika niż tyle temperatura półki nie zmienia się już w poprzek. */
const ZASIEG_POLKI = 150;

interface Siatka {
  z: Tablica;
  y: Tablica;
  symetryczne: boolean;
  /** Dla każdej komórki: 0 = pusto, 1 = beton nośny, 2 = osłona, 3 = otwór wewnątrz przekroju. */
  komorki: Uint8Array;
  szerokosci: Tablica;
  /** Czy bok siatki to miejsce ucięcia półki, a nie powierzchnia betonu. */
  uciete: { lewy: boolean; prawy: boolean };
}

/** Linie co najwyżej co `krok`, przez wszystkie punkty. Punkty bliższe niż 4 mm sklejamy, bo cienka komórka wymagałaby bardzo krótkiego kroku czasu. */
function podzial(punkty: readonly number[], krok: number): Tablica {
  const p = [...new Set(punkty)].sort((a, b) => a - b);
  const glowne = p.filter((v, i) => i === 0 || i === p.length - 1 || (v - p[i - 1]! >= 4 && p.at(-1)! - v >= 4));
  const linie = [glowne[0]!];
  for (let i = 1; i < glowne.length; i++) {
    const [a, b] = [glowne[i - 1]!, glowne[i]!];
    const n = Math.max(1, Math.ceil((b - a) / krok - 1e-9));
    for (let k = 1; k <= n; k++) linie.push(a + ((b - a) * k) / n);
  }
  return Float64Array.from(linie);
}

function zbudujSiatke(obrys: readonly Prostokat[], { strony, oslona }: WarunkiPozaru, krok: number): Siatka {
  const h = Math.max(...obrys.map((p) => p.y1));
  const doGory = (p: Prostokat) => p.y1 >= h - 1e-9;
  const zOslona = oslona === 0 ? obrys : obrys.map((p) => ({
    y0: p.y0 - oslona, y1: doGory(p) && strony === 'trzy' ? p.y1 : p.y1 + oslona, z0: p.z0 - oslona, z1: p.z1 + oslona,
  }));
  const symetryczne = obrys.every((p) => obrys.some((q) => q.y0 === p.y0 && q.y1 === p.y1 && Math.abs(q.z0 + p.z1) < 1e-9 && Math.abs(q.z1 + p.z0) < 1e-9));

  // Półkę ucinamy tylko pod stropem. Przy ogniu z góry albo na dole belki jej koniec też się grzeje.
  const zasieg = (bok: (p: Prostokat) => number) => {
    const calosc = Math.max(...zOslona.map(bok));
    if (strony === 'cztery') return { granica: calosc, reszta: 0 };
    const poziomy = [...new Set(zOslona.flatMap((p) => [p.y0, p.y1]))].sort((a, b) => a - b);
    let najwezej = Infinity;
    let nizej = -Infinity;
    for (let i = 1; i < poziomy.length; i++) {
      const y = (poziomy[i - 1]! + poziomy[i]!) / 2;
      const tutaj = zOslona.filter((p) => p.y0 < y && y < p.y1);
      const najdalej = Math.max(...tutaj.map(bok));
      najwezej = Math.min(najwezej, najdalej);
      if (!tutaj.some(doGory)) nizej = Math.max(nizej, najdalej);
    }
    const granica = Math.min(calosc, Math.max(nizej, najwezej + ZASIEG_POLKI));
    return { granica, reszta: calosc - granica };
  };
  const prawy = zasieg((p) => p.z1);
  const lewy = symetryczne ? { granica: 0, reszta: 0 } : zasieg((p) => -p.z0);
  const wSiatce = (v: number) => Math.min(prawy.granica, Math.max(-lewy.granica, v));

  const wszystkie = [...obrys, ...zOslona];
  const z = podzial([-lewy.granica, prawy.granica, ...wszystkie.flatMap((p) => [wSiatce(p.z0), wSiatce(p.z1)])], krok);
  const y = podzial(wszystkie.flatMap((p) => [p.y0, p.y1]), krok);
  const [kz, ky] = [z.length - 1, y.length - 1];
  const komorki = new Uint8Array(kz * ky);
  const szerokosci = new Float64Array(kz * ky);
  const zawiera = (lista: readonly Prostokat[], zs: number, ys: number) => lista.some((p) => zs > p.z0 && zs < p.z1 && ys > p.y0 && ys < p.y1);
  const srodek = (t: Tablica, i: number) => (t[i]! + t[i + 1]!) / 2;
  for (let j = 0; j < ky; j++) {
    for (let i = 0; i < kz; i++) {
      const [zs, ys] = [srodek(z, i), srodek(y, j)];
      if (!zawiera(obrys, zs, ys)) {
        if (oslona > 0 && zawiera(zOslona, zs, ys)) komorki[j * kz + i] = 2;
        continue;
      }
      komorki[j * kz + i] = 1;
      const poza = (i === kz - 1 ? prawy.reszta : 0) + (i === 0 && !symetryczne ? lewy.reszta : 0);
      szerokosci[j * kz + i] = (symetryczne ? 2 : 1) * (z[i + 1]! - z[i]! + poza);
    }
  }
  oznaczOtwory(obrys, z, y, symetryczne, komorki);
  return { z, y, symetryczne, komorki, szerokosci, uciete: { lewy: symetryczne || lewy.reszta > 0, prawy: prawy.reszta > 0 } };
}

/** Otwór to miejsce bez betonu, z którego w każdą z czterech stron trafia się na beton. Osłony w środku nie ma. */
function oznaczOtwory(obrys: readonly Prostokat[], z: Tablica, y: Tablica, symetryczne: boolean, komorki: Uint8Array): void {
  if (obrys.length < 3) return;
  const kz = z.length - 1;
  komorki.forEach((rodzaj, w) => {
    if (rodzaj === 1) return;
    const i = w % kz;
    const j = (w - i) / kz;
    const zs = (z[i]! + z[i + 1]!) / 2;
    const ys = (y[j]! + y[j + 1]!) / 2;
    const wWierszu = obrys.filter((p) => ys > p.y0 && ys < p.y1);
    const wKolumnie = obrys.filter((p) => zs > p.z0 && zs < p.z1);
    const zamkniete = wWierszu.some((p) => p.z0 > zs) && (symetryczne || wWierszu.some((p) => p.z1 < zs))
      && wKolumnie.some((p) => p.y0 > ys) && wKolumnie.some((p) => p.y1 < ys);
    if (zamkniete) komorki[w] = 3;
  });
}

// --- Materiał jako tablice względem ciepła ---

interface TabliceCiepla {
  /** Co ile J/m³ jest następny punkt. */
  dH: number;
  /** Temperatura i Φ = ∫λ dT. */
  T: Tablica;
  F: Tablica;
  H20: number;
  cMin: number;
  lambdaMax: number;
}

const PUNKTY = 8192;

function tabliceCiepla(wilgotnosc: number): TabliceCiepla {
  const krok = 0.25;
  const n = 1400 / krok;
  const H = new Float64Array(n + 1);
  const F = new Float64Array(n + 1);
  let cMin = Infinity;
  let lambdaMax = 0;
  for (let i = 1; i <= n; i++) {
    const T = (i - 0.5) * krok;
    const c = cieploWlasciwe(T, wilgotnosc) * gestosc(T);
    const l = przewodnosc(T);
    cMin = Math.min(cMin, c);
    lambdaMax = Math.max(lambdaMax, l);
    H[i] = H[i - 1]! + c * krok;
    F[i] = F[i - 1]! + l * krok;
  }
  const dH = H[n]! / PUNKTY;
  const wynik = { T: new Float64Array(PUNKTY + 2), F: new Float64Array(PUNKTY + 2) };
  for (let i = 0, k = 0; i <= PUNKTY; i++) {
    while (k < n - 1 && H[k + 1]! < i * dH) k++;
    const u = (i * dH - H[k]!) / (H[k + 1]! - H[k]!);
    wynik.T[i] = (k + u) * krok;
    wynik.F[i] = F[k]! + u * (F[k + 1]! - F[k]!);
  }
  return { dH, ...wynik, H20: H[20 / krok]!, cMin, lambdaMax };
}

// --- Rozwiązanie ---

const SIGMA = 5.67e-8;
/** PN-EN 1991-1-2: konwekcja przy krzywej ISO 834 i na stronie nienagrzewanej (z promieniowaniem), W/m²K. */
const ALFA_OGNIA = 25;
const ALFA_ZIMNA = 9;
/** Emisyjność betonu, PN-EN 1992-1-2, 2.2(2). */
const EMISYJNOSC = 0.7;
/** Najdłuższy krok, s. Dłuższy jest jeszcze stabilny, ale gubi szybki wzrost temperatury na początku pożaru. */
const KROK_CZASU = 15;

/** Dokładność rozwiązania. Zmieniają ją tylko testy zbieżności. */
export interface Dokladnosc {
  krokSiatki?: number;
  krokCzasu?: number;
}

export function policzPole(obrys: readonly Prostokat[], warunki: WarunkiPozaru, { krokSiatki = KROK_SIATKI, krokCzasu = KROK_CZASU }: Dokladnosc = {}): PoleTemperatury {
  const { z, y, symetryczne, komorki, szerokosci, uciete } = zbudujSiatke(obrys, warunki, krokSiatki);
  const tab = tabliceCiepla(warunki.wilgotnosc);
  const [nz, ny] = [z.length, y.length];
  const n = nz * ny;
  // Objętość węzła, przewodności do sąsiada z prawej i z góry oraz długość ściany grzanej i chłodzonej, wszystko na metr belki.
  const V = new Float64Array(n);
  const gz = new Float64Array(n);
  const gy = new Float64Array(n);
  const ogien = new Float64Array(n);
  const zimna = new Float64Array(n);
  const kz = nz - 1;
  const pelna = (i: number, j: number) => i >= 0 && i < kz && j >= 0 && j < ny - 1 && komorki[j * kz + i]! % 3 > 0;
  const otwor = (i: number, j: number) => i >= 0 && i < kz && j >= 0 && j < ny - 1 && komorki[j * kz + i] === 3;
  for (let j = 0; j < ny - 1; j++) {
    for (let i = 0; i < kz; i++) {
      if (!pelna(i, j)) continue;
      const dz = (z[i + 1]! - z[i]!) / 1000;
      const dy = (y[j + 1]! - y[j]!) / 1000;
      const a = j * nz + i;
      const g = a + nz;
      for (const w of [a, a + 1, g, g + 1]) V[w]! += (dz * dy) / 4;
      gz[a]! += dy / 2 / dz;
      gz[g]! += dy / 2 / dz;
      gy[a]! += dz / 2 / dy;
      gy[a + 1]! += dz / 2 / dy;
      const sciana = (sasiadI: number, sasiadJ: number, w1: number, w2: number, dlugosc: number) => {
        // Powietrze zamknięte w skrzynce prawie nie wymienia ciepła, a promieniowanie w środku pomijamy.
        if (pelna(sasiadI, sasiadJ) || otwor(sasiadI, sasiadJ)) return;
        const cel = sasiadJ === ny - 1 && warunki.strony === 'trzy' ? zimna : ogien;
        cel[w1]! += dlugosc / 2;
        cel[w2]! += dlugosc / 2;
      };
      sciana(i, j - 1, a, a + 1, dz);
      sciana(i, j + 1, g, g + 1, dz);
      if (i > 0 || !uciete.lewy) sciana(i - 1, j, a, g, dy);
      if (i < kz - 1 || !uciete.prawy) sciana(i + 1, j, a + 1, g + 1, dy);
    }
  }

  // Warunek stateczności samego przewodzenia. Wymianę z gazem liczymy z wyprzedzeniem, więc kroku nie ogranicza.
  let dt = krokCzasu;
  for (let w = 0; w < n; w++) {
    if (V[w] === 0) continue;
    const g = gz[w]! + gy[w]! + (w % nz > 0 ? gz[w - 1]! : 0) + (w >= nz ? gy[w - nz]! : 0);
    dt = Math.min(dt, (0.9 * V[w]! * tab.cMin) / (g * tab.lambdaMax));
  }

  const H = new Float64Array(n).fill(tab.H20);
  const Q = new Float64Array(n);
  const F = new Float64Array(n);
  const odwrotnosc = V.map((v) => (v > 0 ? 1 / v : 0));
  const brzeg = Uint32Array.from([...V.keys()].filter((w) => ogien[w]! > 0 || zimna[w]! > 0));
  const wynik = new Float32Array(n * (LICZBA_KLATEK + 1));
  const cieplo = new Float64Array(LICZBA_KLATEK + 1);
  let pochloniete = 0;
  const zapisz = (klatka: number) => {
    for (let w = 0; w < n; w++) {
      const s = H[w]! / tab.dH;
      const i = Math.floor(s);
      wynik[klatka * n + w] = V[w]! > 0 ? tab.T[i]! + (s - i) * (tab.T[i + 1]! - tab.T[i]!) : NaN;
    }
    cieplo[klatka] = ((symetryczne ? 2 : 1) * pochloniete) / 1e6;
  };
  zapisz(0);

  const naKlatke = Math.ceil((KROK_KLATKI * 60) / dt);
  const d = (KROK_KLATKI * 60) / naKlatke;
  for (let klatka = 1; klatka <= LICZBA_KLATEK; klatka++) {
    for (let k = 0; k < naKlatke; k++) {
      for (let w = 0; w < n; w++) {
        const s = H[w]! / tab.dH;
        const i = s | 0;
        const f = tab.F[i]!;
        F[w] = f + (s - i) * (tab.F[i + 1]! - f);
      }
      Q.fill(0);
      for (let w = 0; w < n - 1; w++) {
        const q = gz[w]! * (F[w + 1]! - F[w]!);
        Q[w]! += q;
        Q[w + 1]! -= q;
      }
      for (let w = 0; w < n - nz; w++) {
        const q = gy[w]! * (F[w + nz]! - F[w]!);
        Q[w]! += q;
        Q[w + nz]! -= q;
      }
      const gaz = iso834(((klatka - 1) * KROK_KLATKI * 60 + (k + 0.5) * d) / 60);
      const gaz4 = (gaz + 273.15) ** 4;
      for (const w of brzeg) {
        const s = H[w]! / tab.dH;
        const i = s | 0;
        const dT = tab.T[i + 1]! - tab.T[i]!;
        const T = tab.T[i]! + (s - i) * dT;
        const K = T + 273.15;
        const strumien = ogien[w]! * (ALFA_OGNIA * (gaz - T) + EMISYJNOSC * SIGMA * (gaz4 - K ** 4)) + zimna[w]! * ALFA_ZIMNA * (20 - T);
        // Powierzchnia, która się ogrzeje, przyjmie mniej ciepła. Uwzględniamy to od razu w tym samym kroku.
        const spadek = (ogien[w]! * (ALFA_OGNIA + 4 * EMISYJNOSC * SIGMA * K ** 3) + zimna[w]! * ALFA_ZIMNA) * (dT / tab.dH);
        const dH = (d * (Q[w]! + strumien)) / (V[w]! + d * spadek);
        pochloniete += d * (strumien - spadek * dH);
        H[w]! += dH;
        Q[w] = 0;
      }
      for (let w = 0; w < n; w++) H[w]! += d * Q[w]! * odwrotnosc[w]!;
    }
    zapisz(klatka);
  }
  return { z, y, symetryczne, czasy: Float64Array.from({ length: LICZBA_KLATEK + 1 }, (_, i) => i * KROK_KLATKI), T: wynik, szerokosci, cieplo };
}

/** Tyle ostatnich pól pamiętamy. Jedno zajmuje poniżej 1 MB. */
const POJEMNOSC = 16;
const zapamietane = new Map<string, PoleTemperatury>();

export function poleTemperatury(geometria: Geometria, { strony, wilgotnosc, oslona }: WarunkiPozaru): PoleTemperatury {
  const obrys = obrysPrzekroju(geometria);
  const klucz = JSON.stringify([strony, wilgotnosc, oslona, obrys.map((p) => [p.y0, p.y1, p.z0, p.z1])]);
  const pole = zapamietane.get(klucz) ?? policzPole(obrys, { strony, wilgotnosc, oslona });
  // Ponowny zapis przesuwa pole na koniec kolejki.
  zapamietane.delete(klucz);
  zapamietane.set(klucz, pole);
  if (zapamietane.size > POJEMNOSC) zapamietane.delete(zapamietane.keys().next().value!);
  return pole;
}

/** Temperatura punktu przekroju w każdej klatce, °C. Interpolacja dwuliniowa. */
export function przebiegTemperatury(pole: PoleTemperatury, zPunktu: number, yPunktu: number): Tablica {
  const { z, y, T } = pole;
  const [nz, ny] = [z.length, y.length];
  const [i, a] = miejsce(z, pole.symetryczne ? Math.abs(zPunktu) : zPunktu);
  const [j, b] = miejsce(y, yPunktu);
  const w = j * nz + i;
  return Float64Array.from(pole.czasy, (_, klatka) => {
    const k = klatka * nz * ny + w;
    return (1 - b) * ((1 - a) * T[k]! + a * T[k + 1]!) + b * ((1 - a) * T[k + nz]! + a * T[k + nz + 1]!);
  });
}

/**
 * To samo dla pręta, który na pewno leży w betonie. Na brzegu otworu albo w ściance cieńszej niż oczko siatki sąsiaduje z pustym węzłem,
 * więc bierze temperaturę najbliższego, w którym jest beton.
 */
export function przebiegWBetonie(pole: PoleTemperatury, zPunktu: number, yPunktu: number): Tablica {
  const przebieg = przebiegTemperatury(pole, zPunktu, yPunktu);
  if (!Number.isNaN(przebieg[0])) return przebieg;
  const { z, y, T } = pole;
  const [nz, ny] = [z.length, y.length];
  let naj = 0;
  let najblizej = Infinity;
  for (let k = 0; k < nz * ny; k++) {
    const odleglosc = Math.hypot(z[k % nz]! - (pole.symetryczne ? Math.abs(zPunktu) : zPunktu), y[Math.floor(k / nz)]! - yPunktu);
    if (!Number.isNaN(T[k]) && odleglosc < najblizej) [najblizej, naj] = [odleglosc, k];
  }
  return Float64Array.from(pole.czasy, (_, klatka) => T[klatka * nz * ny + naj]!);
}

/** Numer komórki i położenie w niej od 0 do 1. Punkt spoza siatki trafia na jej brzeg. */
function miejsce(linie: Tablica, v: number): [number, number] {
  let i = 0;
  while (i < linie.length - 2 && linie[i + 1]! < v) i++;
  return [i, Math.min(1, Math.max(0, (v - linie[i]!) / (linie[i + 1]! - linie[i]!)))];
}
