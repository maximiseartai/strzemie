/**
 * Dwuteowniki i rury kwadratowe do doboru w projekcie z przemieszczeń. Pole i moment bezwładności walcowanych profili liczymy z wymiarów
 * razem z zaokrągleniami, a dla IN, którego półki są pochylone, bierzemy je z tablic. Dane: EN 10365, dla IN dawna PN-91/H-93407.
 */
import { skrajne, type Policzony, type Rachunek, type Uklad } from '@strzemie/uklady';

export interface Profil {
  nazwa: string;
  rodzina: 'IPE' | 'HEA' | 'HEB' | 'IN' | 'RK';
  /** mm. */
  h: number;
  b: number;
  /** cm², cm⁴, cm³. */
  A: number;
  I: number;
  W: number;
}

/** h, b, środnik, półka, promień, mm. */
type Dwuteownik = readonly [h: number, b: number, tw: number, tf: number, r: number];
const IPE: Record<number, Dwuteownik> = {
  80: [80, 46, 3.8, 5.2, 5], 100: [100, 55, 4.1, 5.7, 7], 120: [120, 64, 4.4, 6.3, 7], 140: [140, 73, 4.7, 6.9, 7], 160: [160, 82, 5, 7.4, 9], 180: [180, 91, 5.3, 8, 9],
  200: [200, 100, 5.6, 8.5, 12], 220: [220, 110, 5.9, 9.2, 12], 240: [240, 120, 6.2, 9.8, 15], 270: [270, 135, 6.6, 10.2, 15], 300: [300, 150, 7.1, 10.7, 15], 330: [330, 160, 7.5, 11.5, 18],
  360: [360, 170, 8, 12.7, 18], 400: [400, 180, 8.6, 13.5, 21], 450: [450, 190, 9.4, 14.6, 21], 500: [500, 200, 10.2, 16, 21], 550: [550, 210, 11.1, 17.2, 24], 600: [600, 220, 12, 19, 24],
};
const HEB: Record<number, Dwuteownik> = {
  100: [100, 100, 6, 10, 12], 120: [120, 120, 6.5, 11, 12], 140: [140, 140, 7, 12, 12], 160: [160, 160, 8, 13, 15], 180: [180, 180, 8.5, 14, 15], 200: [200, 200, 9, 15, 18],
  220: [220, 220, 9.5, 16, 18], 240: [240, 240, 10, 17, 21], 260: [260, 260, 10, 17.5, 24], 280: [280, 280, 10.5, 18, 24], 300: [300, 300, 11, 19, 27],
};
const HEA: Record<number, Dwuteownik> = {
  100: [96, 100, 5, 8, 12], 120: [114, 120, 5, 8, 12], 140: [133, 140, 5.5, 8.5, 12], 160: [152, 160, 6, 9, 15], 180: [171, 180, 6, 9.5, 15], 200: [190, 200, 6.5, 10, 18],
  220: [210, 220, 7, 11, 18], 240: [230, 240, 7.5, 12, 21], 260: [250, 260, 7.5, 12.5, 24], 280: [270, 280, 8, 13, 24], 300: [290, 300, 8.5, 14, 27],
};
/** Wysokość = numer, szerokość mm, A cm², I cm⁴. */
const IN: Record<number, readonly [number, number, number]> = {
  80: [42, 7.57, 77.8], 100: [50, 10.6, 171], 120: [58, 14.2, 328], 140: [66, 18.2, 573], 160: [74, 22.8, 935], 180: [82, 27.9, 1450], 200: [90, 33.4, 2140], 220: [98, 39.5, 3060],
  240: [106, 46.1, 4250], 260: [113, 53.3, 5740], 280: [119, 61, 7590], 300: [125, 69, 9800], 320: [131, 77.7, 12510], 340: [137, 86.7, 15700], 360: [143, 97, 19610], 400: [155, 118, 29210],
};
/** Rury kwadratowe: bok i ścianka, mm. */
const RK: readonly (readonly [number, number])[] = [[40, 4], [50, 4], [60, 4], [70, 5], [80, 5], [90, 5], [100, 5], [100, 6.3], [120, 6.3], [140, 6.3], [140, 8], [160, 8], [180, 8], [200, 10]];

function dwuteownik(nazwa: string, rodzina: Profil['rodzina'], [h, b, tw, tf, r]: Dwuteownik): Profil {
  const hw = h - 2 * tf;
  // Cztery zaokrąglenia między środnikiem a półką: kwadrat r × r bez ćwiartki koła, ze środkiem ciężkości 0,2234 r od narożnika.
  const Ar = (1 - Math.PI / 4) * r * r;
  const y = hw / 2 - (r * (10 - 3 * Math.PI)) / (12 - 3 * Math.PI);
  const Ir = (1 / 3 - Math.PI / 16 - 1 / (9 * (4 - Math.PI))) * r ** 4;
  const A = 2 * b * tf + hw * tw + 4 * Ar;
  const I = (b * h ** 3 - (b - tw) * hw ** 3) / 12 + 4 * (Ir + Ar * y * y);
  return { nazwa, rodzina, h, b, A: A / 100, I: I / 1e4, W: I / 1e4 / (h / 20) };
}

/** Od najlżejszego w każdej rodzinie. */
export const PROFILE: readonly Profil[] = [
  ...Object.entries(IPE).map(([n, d]) => dwuteownik(`IPE ${n}`, 'IPE', d)),
  ...Object.entries(HEA).map(([n, d]) => dwuteownik(`HEA ${n}`, 'HEA', d)),
  ...Object.entries(HEB).map(([n, d]) => dwuteownik(`HEB ${n}`, 'HEB', d)),
  ...Object.entries(IN).map(([n, [b, A, I]]): Profil => ({ nazwa: `IN ${n}`, rodzina: 'IN', h: Number(n), b, A, I, W: I / (Number(n) / 20) })),
  ...RK.map(([a, t]): Profil => {
    const s = a - 2 * t;
    const I = (a ** 4 - s ** 4) / 12e4;
    return { nazwa: `RK ${a}×${String(t).replace('.', ',')}`, rodzina: 'RK', h: a, b: a, A: (a * a - s * s) / 100, I, W: I / (a / 20) };
  }),
];

/** Stal w zadaniach z Poznania, MPa. */
export const E_STALI = 205_000;
export const SIGMA_DOP = 200;

/**
 * Ten sam układ z jednym profilem we wszystkich prętach, jak każe projekt. Rama liczy się z samego zginania, tak jak w tabeli „wpływ M”,
 * więc jej pręty się nie wydłużają. Kratownica pracuje tylko na wydłużenie.
 */
export function zProfilem(zadany: Uklad, p: Profil): Uklad {
  const { zapis: _zapis, ...uklad } = zadany;
  const kratownica = uklad.prety.every((q) => q.praca === 'osiowa');
  return {
    ...uklad, materialy: [],
    // MPa · cm² i MPa · cm⁴ na kN i kNm².
    przekroje: [{ id: p.nazwa, rodzaj: 'sztywnosc', nazwa: p.nazwa, h: p.h, b: p.b, ...(kratownica ? { EA: (E_STALI * p.A) / 10 } : { EI: (E_STALI * p.I) / 1e5 }) }],
    prety: uklad.prety.map(({ material: _material, ...q }) => ({ ...q, przekroj: p.nazwa })),
  };
}

/** Największe naprężenie |N|/A + |M|/W w prętach, MPa, i pręt, w którym jest. Wykresy zależą od A i I tylko w układach niewyznaczalnych. */
export function naprezenie(r: Rachunek, p: Profil): { sigma: number; pret: number } {
  const wynik: Policzony = r.wynik;
  return wynik.model.prety.reduce((naj, _, nr) => {
    const najw = (q: 'M' | 'N') => { const { min, max } = skrajne(wynik, r.stan, nr, q); return Math.max(Math.abs(min.wartosc), Math.abs(max.wartosc)); };
    const sigma = (najw('N') / p.A) * 10 + (najw('M') / p.W) * 1000;
    return sigma > naj.sigma ? { sigma, pret: nr } : naj;
  }, { sigma: 0, pret: 0 });
}
