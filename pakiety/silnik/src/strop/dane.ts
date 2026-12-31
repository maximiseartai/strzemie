/** Ciężary i obciążenia użytkowe z research/dane/obciazenia.json. Test `strop.test.ts` porównuje je z tym plikiem. */
import type { IdOddzialywania } from '../schemat.ts';
import type { Strop, Uzytkowanie, Warstwa } from './schemat.ts';

/** Warstwy do wyboru, z grubością, od której zwykle się zaczyna. Ciężary: PN-EN 1991-1-1 tabl. A.1 do A.5, a gdzie ich nie podaje, PN-82/B-02001. */
export const MATERIALY_WARSTW = [
  { nazwa: 'Żelbet', grubosc: 180, ciezar: 25 },
  { nazwa: 'Beton', grubosc: 100, ciezar: 24 },
  { nazwa: 'Jastrych', grubosc: 50, ciezar: 21 },
  { nazwa: 'Styropian', grubosc: 30, ciezar: 0.45 },
  { nazwa: 'Wełna twarda', grubosc: 30, ciezar: 2 },
  { nazwa: 'Płytki', grubosc: 10, ciezar: 21 },
  { nazwa: 'Parkiet', grubosc: 15, ciezar: 7 },
  { nazwa: 'Lastryko', grubosc: 30, ciezar: 22 },
  { nazwa: 'Granit', grubosc: 20, ciezar: 28 },
  { nazwa: 'Asfalt lany', grubosc: 30, ciezar: 22.5 },
  { nazwa: 'Papa', grubosc: 10, ciezar: 11 },
  { nazwa: 'Tynk', grubosc: 15, ciezar: 19 },
  { nazwa: 'Tynk gipsowy', grubosc: 10, ciezar: 12 },
] as const satisfies readonly Warstwa[];

/** Stropy gęstożebrowe, ważone razem z nadbetonem. */
export const STROPY_GESTOZEBROWE = [
  { nazwa: 'Akermana 15+3', g: 2.31 },
  { nazwa: 'Akermana 18+3', g: 2.59 },
  { nazwa: 'Akermana 20+3', g: 2.83 },
  { nazwa: 'Akermana 22+3', g: 3.06 },
  { nazwa: 'DZ-3', g: 2.6 },
] as const satisfies readonly Warstwa[];

interface OpisUzytkowania {
  nazwa: string;
  dzialanie: IdOddzialywania;
  /** Wartość zalecana w EN 1991-1-1, kN/m². */
  q: number;
  /** Przedział, w którym norma pozwala wybrać wartość. */
  zakres: readonly [number, number];
  /** Najmniejsza wartość, na jaką pozwala załącznik krajowy: dolna granica przedziału. Dla A do D mówi to NB.1, dla reszty ITB 2010. null = nie znaleziono. */
  zalacznikPL: number | null;
}

const opis = (nazwa: string, dzialanie: IdOddzialywania, q: number, od: number, dokad: number, zalacznikPL: number | null = od): OpisUzytkowania =>
  ({ nazwa, dzialanie, q, zakres: [od, dokad], zalacznikPL });

/** Domyślna jest wartość zalecana. Polski załącznik każe wziąć co najmniej dolną granicę przedziału z tablicy 6.2, a żadna nasza nie jest od niej mniejsza. */
export const OPIS_UZYTKOWANIA: Record<Uzytkowanie, OpisUzytkowania> = {
  'A-stropy': opis('Mieszkanie', 'A', 2, 1.5, 2),
  'A-schody': opis('Schody', 'A', 2, 2, 4),
  'A-balkony': opis('Balkon', 'A', 2.5, 2.5, 4),
  B: opis('Biuro', 'B', 3, 2, 3),
  C1: opis('Szkoła, lokal', 'C', 3, 2, 3),
  C2: opis('Kino, kościół', 'C', 4, 3, 4),
  C3: opis('Hotel, muzeum', 'C', 5, 3, 5),
  C4: opis('Sala taneczna', 'C', 5, 4.5, 5),
  C5: opis('Tłum', 'C', 5, 5, 7.5),
  D1: opis('Sklep', 'D', 4, 4, 5),
  D2: opis('Dom towarowy', 'D', 5, 4, 5),
  E1: opis('Magazyn', 'E', 7.5, 7.5, 7.5),
  F: opis('Garaż do 30 kN', 'F', 2.5, 1.5, 2.5),
  G: opis('Pojazdy do 160 kN', 'Gp', 5, 5, 5),
  H: opis('Dach', 'H', 0.4, 0, 1, null),
};

/** Obciążenie zastępcze od przestawnych ścianek, PN-EN 1991-1-1 p. 6.3.1.2(8). `doCiezaru` w kN na metr ściany. */
export const SCIANKI = [
  { q: 0.5, doCiezaru: 1 },
  { q: 0.8, doCiezaru: 2 },
  { q: 1.2, doCiezaru: 3 },
] as const;

export const GOTOWE_STROPY = ['mieszkanie', 'biuro', 'garaz', 'dach'] as const;
export type GotowyStrop = (typeof GOTOWE_STROPY)[number];

const warstwa = (nazwa: (typeof MATERIALY_WARSTW)[number]['nazwa'], grubosc: number): Warstwa => ({ ...MATERIALY_WARSTW.find((m) => m.nazwa === nazwa)!, grubosc });
const podloga = (plyta: number): Warstwa[] =>
  [warstwa('Płytki', 10), warstwa('Jastrych', 50), warstwa('Styropian', 30), warstwa('Żelbet', plyta), warstwa('Tynk', 15)];

/** Zestawy warstw z `warstwy_typowe`. To punkt wyjścia do zmiany, a nie zalecenie. */
export const ZAWARTOSC_STROPU: Record<GotowyStrop, Pick<Strop, 'warstwy' | 'uzytkowanie' | 'q' | 'scianki'>> = {
  mieszkanie: { warstwy: podloga(180), uzytkowanie: 'A-stropy', q: OPIS_UZYTKOWANIA['A-stropy'].q, scianki: 0.8 },
  biuro: { warstwy: podloga(200), uzytkowanie: 'B', q: OPIS_UZYTKOWANIA.B.q, scianki: 0.8 },
  garaz: { warstwy: [warstwa('Jastrych', 25), warstwa('Żelbet', 200)], uzytkowanie: 'F', q: OPIS_UZYTKOWANIA.F.q, scianki: 0 },
  dach: { warstwy: [warstwa('Papa', 10), warstwa('Styropian', 250), warstwa('Jastrych', 40), warstwa('Żelbet', 180), warstwa('Tynk', 15)], uzytkowanie: 'H', q: OPIS_UZYTKOWANIA.H.q, scianki: 0 },
};
