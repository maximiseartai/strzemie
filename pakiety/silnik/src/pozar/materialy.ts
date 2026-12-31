/** Beton i stal w ogniu wg PN-EN 1992-1-2, rozdz. 3 i 4.2.4. Temperatura w °C, naprężenia w MPa. */
import type { Beton, Stal } from '../materialy.ts';
import type { UstawieniaPozaru } from './ustawienia.ts';

/** Krzywa odcinkowo liniowa, tablicowana co 1°C przy pierwszym odczycie. Wszystkie załamania w normie leżą w pełnych stopniach, więc odczyt jest dokładny. */
export interface Krzywa {
  readonly T: readonly number[];
  readonly wartosci: readonly number[];
  tablica: Float64Array | null;
}

const T_MAX = 1400;

/** Najwyższa temperatura, dla której norma podaje własności. Wyżej materiał nie ma już wytrzymałości. */
export const T_NORMY = 1200;

const krzywa = (T: readonly number[], wartosci: readonly number[]): Krzywa => ({ T, wartosci, tablica: null });

function stablicuj({ T, wartosci }: Krzywa): Float64Array {
  const wynik = new Float64Array(T_MAX + 2);
  let i = 0;
  for (let t = 0; t < wynik.length; t++) {
    while (i < T.length - 2 && t > T[i + 1]!) i++;
    const u = Math.min(1, Math.max(0, (t - T[i]!) / (T[i + 1]! - T[i]!)));
    wynik[t] = wartosci[i]! + u * (wartosci[i + 1]! - wartosci[i]!);
  }
  return wynik;
}

export function odczytaj(wlasnosc: Krzywa, T: number): number {
  const k = (wlasnosc.tablica ??= stablicuj(wlasnosc));
  const i = Math.min(T_MAX, Math.max(0, Math.floor(T)));
  return k[i]! + (T - i) * (k[i + 1]! - k[i]!);
}

const CO_SETKE = [20, 100, 200, 300, 400, 500, 600, 700, 800, 900, 1000, 1100, 1200];

/** Jaka część wytrzymałości betonu na ściskanie zostaje, tablice 3.1 i 6.1N. */
const KC = {
  krzemionkowe: krzywa(CO_SETKE, [1, 1, 0.95, 0.85, 0.75, 0.6, 0.45, 0.3, 0.15, 0.08, 0.04, 0.01, 0]),
  wapienne: krzywa(CO_SETKE, [1, 1, 0.97, 0.91, 0.85, 0.74, 0.6, 0.43, 0.27, 0.15, 0.06, 0.02, 0]),
  /** C55/67 i C60/75. */
  wysoki1: krzywa([20, 50, 100, 250, 300, 400, 800, 900, 1000, 1100, 1200], [1, 1, 0.9, 0.9, 0.85, 0.75, 0.15, 0.08, 0.04, 0.01, 0]),
  /** C70/85 i C80/95. */
  wysoki2: krzywa([20, 50, 100, 400, 800, 1200], [1, 1, 0.75, 0.75, 0.15, 0]),
  /** C90/105. */
  wysoki3: krzywa([20, 50, 100, 200, 300, 400, 500, 600, 800, 900, 1000, 1100, 1200], [1, 1, 0.75, 0.7, 0.65, 0.45, 0.3, 0.25, 0.15, 0.08, 0.04, 0.01, 0]),
};

/** Beton o wysokiej wytrzymałości słabnie szybciej, dlatego ma osobne krzywe, 6.1. */
export const krzywaBetonu = ({ fck }: Beton, kruszywo: UstawieniaPozaru['kruszywo']): Krzywa =>
  fck <= 50 ? KC[kruszywo] : fck <= 60 ? KC.wysoki1 : fck <= 80 ? KC.wysoki2 : KC.wysoki3;

/** Jaka część wytrzymałości betonu na rozciąganie zostaje, 3.2.2.2. */
export const KCT = krzywa([20, 100, 600, 1200], [1, 1, 0, 0]);

export interface KrzyweStali {
  /** Granica plastyczności przy odkształceniu 2%. */
  sy: Krzywa;
  /** Granica proporcjonalności. */
  sp: Krzywa;
  /** Moduł sprężystości. */
  E: Krzywa;
}

/** Tablica 3.2a, klasa N. Klasę X wolno przyjąć tylko z wynikami badań stali. */
const STAL: Record<'goraca' | 'zimna', KrzyweStali> = {
  goraca: {
    sy: krzywa(CO_SETKE, [1, 1, 1, 1, 1, 0.78, 0.47, 0.23, 0.11, 0.06, 0.04, 0.02, 0]),
    sp: krzywa(CO_SETKE, [1, 1, 0.81, 0.61, 0.42, 0.36, 0.18, 0.07, 0.05, 0.04, 0.02, 0.01, 0]),
    E: krzywa(CO_SETKE, [1, 1, 0.9, 0.8, 0.7, 0.6, 0.31, 0.13, 0.09, 0.07, 0.04, 0.02, 0]),
  },
  zimna: {
    sy: krzywa(CO_SETKE, [1, 1, 1, 1, 0.94, 0.67, 0.4, 0.12, 0.11, 0.08, 0.05, 0.03, 0]),
    sp: krzywa(CO_SETKE, [1, 0.96, 0.92, 0.81, 0.63, 0.44, 0.26, 0.08, 0.06, 0.05, 0.03, 0.02, 0]),
    E: krzywa(CO_SETKE, [1, 1, 0.87, 0.72, 0.56, 0.4, 0.24, 0.08, 0.06, 0.05, 0.03, 0.02, 0]),
  },
};

/** Klasa ciągliwości A to zwykle stal walcowana na zimno, B i C na gorąco. Decyduje producent, więc użytkownik może to zmienić. */
export const czyNaZimno = (stal: Stal, { stalNaZimno }: Pick<UstawieniaPozaru, 'stalNaZimno'>): boolean => stalNaZimno ?? stal.gatunek === 'B500A';

export const krzyweStali = (naZimno: boolean): KrzyweStali => STAL[naZimno ? 'zimna' : 'goraca'];

/** Strzemiona i pręty, które wydłużają się o mniej niż 2%, 4.2.4.3, klasa N. */
export const KS_STRZEMION = krzywa([20, 100, 400, 500, 700, 1200], [1, 1, 0.7, 0.57, 0.1, 0]);

/** Krzywa odniesienia do tablic, 5.2(6) i rys. 5.1: jaka część f_yk zostaje w temperaturze krytycznej. */
const ODNIESIENIA = [[1, 350], [0.6, 500], [0.1, 700], [0, 1200]] as const;

/** Temperatura, przy której pręt o wykorzystaniu `k` = σ_s,fi/f_yk zaczyna płynąć, 5.2(7). */
export function temperaturaKrytyczna(k: number): number {
  const i = Math.max(1, ODNIESIENIA.findIndex(([k1]) => k >= k1));
  const [k0, T0] = ODNIESIENIA[i - 1]!;
  const [k1, T1] = ODNIESIENIA[i]!;
  return T0 + ((T1 - T0) * (k0 - Math.min(k, 1))) / (k0 - k1);
}

// --- Odkształcenia, do metody z równowagą odkształceń ---

/** Beton ściskany, tablica 3.1: skrócenie przy największym naprężeniu i skrócenie, przy którym nic już nie przenosi. */
export const EPS_C1 = krzywa(CO_SETKE, [0.0025, 0.004, 0.0055, 0.007, 0.01, 0.015, 0.025, 0.025, 0.025, 0.025, 0.025, 0.025, 0.025]);
export const EPS_CU1 = krzywa(CO_SETKE, [0.02, 0.0225, 0.025, 0.0275, 0.03, 0.0325, 0.035, 0.0375, 0.04, 0.0425, 0.045, 0.0475, 0.05]);

/** Wydłużenie cieplne betonu, 3.3.1. */
export const wydluzenieBetonu = (T: number, kruszywo: UstawieniaPozaru['kruszywo']): number =>
  (kruszywo === 'krzemionkowe'
    ? (T <= 700 ? -1.8e-4 + 9e-6 * T + 2.3e-11 * T ** 3 : 14e-3)
    : (T <= 805 ? -1.2e-4 + 6e-6 * T + 1.4e-11 * T ** 3 : 12e-3));

/** Wydłużenie cieplne stali, 3.4. */
export const wydluzenieStali = (T: number): number =>
  (T <= 750 ? -2.416e-4 + 1.2e-5 * T + 0.4e-8 * T * T : T <= 860 ? 11e-3 : -6.2e-3 + 2e-5 * T);

/** Pręt w jednej chwili pożaru: wykres z rys. 3.3 rozpisany na stałe. */
export function prawoStali({ fyk, Es, epsUk }: Stal, krzywe: KrzyweStali, T: number): (eps: number) => number {
  const fy = fyk * odczytaj(krzywe.sy, T);
  const fp = Math.min(fy, fyk * odczytaj(krzywe.sp, T));
  const E = Es * odczytaj(krzywe.E, T);
  if (fy <= 0 || E <= 0) return () => 0;
  // Stal klasy ciągliwości A zrywa się wcześniej.
  const [epsT, epsU] = epsUk < 0.05 ? [0.05, 0.1] : [0.15, 0.2];
  const epsP = fp / E;
  const epsY = 0.02;
  const c = (fy - fp) ** 2 / ((epsY - epsP) * E - 2 * (fy - fp));
  const a2 = (epsY - epsP) * (epsY - epsP + c / E);
  const b = Math.sqrt(c * (epsY - epsP) * E + c * c);
  return (eps) => {
    const e = Math.abs(eps);
    const s = e <= epsP ? E * e
      : e < epsY ? fp - c + b * Math.sqrt(Math.max(0, 1 - (epsY - e) ** 2 / a2))
        : e <= epsT ? fy : e < epsU ? (fy * (epsU - e)) / (epsU - epsT) : 0;
    return eps < 0 ? -s : s;
  };
}

// --- Ciepło ---

/** Temperatura gazu w piecu po `min` minutach, krzywa ISO 834, PN-EN 1991-1-2 (3.4). */
export const iso834 = (min: number): number => 20 + 345 * Math.log10(8 * min + 1);

/**
 * Przewodność betonu, dolna granica z 3.3.3, W/mK. Wybór należy do kraju, a załącznik krajowy z 2008 r. nic tu nie postanawia.
 * Dolną krzywą liczono załącznik A normy i lepiej pasuje do pomiarów. Trzyma się jej też norma z 2023 r. powyżej 160°C.
 */
export const przewodnosc = (T: number): number => {
  const t = Math.min(T_NORMY, Math.max(20, T)) / 100;
  return 1.36 - 0.136 * t + 0.0057 * t * t;
};

/** Ciepło właściwe betonu, 3.3.2, J/kgK. Szczyt między 100 a 115°C to ciepło, które zabiera parująca woda. */
export function cieploWlasciwe(T: number, wilgotnosc: number): number {
  const suche = T <= 100 ? 900 : T <= 200 ? 900 + (T - 100) : T <= 400 ? 1000 + (T - 200) / 2 : 1100;
  if (wilgotnosc === 0 || T < 100 || T >= 200) return suche;
  const szczyt = wilgotnosc <= 1.5 ? 900 + (570 * wilgotnosc) / 1.5 : 1470 + (550 * (wilgotnosc - 1.5)) / 1.5;
  return T <= 115 ? szczyt : szczyt + ((1000 - szczyt) * (T - 115)) / 85;
}

/** Gęstość betonu, 3.3.2(3), kg/m³. Maleje, bo woda odchodzi. */
export const gestosc = (T: number): number =>
  2300 * (T <= 115 ? 1 : T <= 200 ? 1 - (0.02 * (T - 115)) / 85 : T <= 400 ? 0.98 - (0.03 * (T - 200)) / 200 : 0.95 - (0.07 * (T - 400)) / 800);
