/**
 * Dokument projektu. Jedyne źródło prawdy o belce, wszystko inne jest z niego wyliczane.
 *
 * Jednostki dokumentu: położenie wzdłuż belki m, wymiary przekroju i prętów mm, siły kN,
 * momenty kNm, obciążenie liniowe kN/m, temperatura °C.
 *
 * Osie: x od lewego końca belki w prawo, y od spodu przekroju w górę, z w poprzek belki od osi symetrii.
 * Obciążenia i ugięcia są dodatnie w dół. Moment zginający dodatni rozciąga dół.
 */
import { z } from 'zod';

const id = z.string().min(1).max(40);
const dodatnia = z.number().positive();
const nieujemna = z.number().nonnegative();

export const KLASY_BETONU = [
  'C12/15', 'C16/20', 'C20/25', 'C25/30', 'C30/37', 'C35/45', 'C40/50',
  'C45/55', 'C50/60', 'C55/67', 'C60/75', 'C70/85', 'C80/95', 'C90/105',
] as const;

/** Najpierw gatunki produkowane dziś, potem dawne, spotykane w istniejących belkach. */
export const GATUNKI_STALI = [
  'B500A', 'B500B', 'B500C', 'B500SP', 'RB500W', 'BSt500S',
  'St0S-b', 'St3SX-b', 'St50B', '18G2-b', '20G2Y-b', '25G2S', '35G2Y', '34GS', '20G2VY-b',
] as const;

export const KLASY_EKSPOZYCJI = [
  'X0', 'XC1', 'XC2', 'XC3', 'XC4', 'XD1', 'XD2', 'XD3', 'XS1', 'XS2', 'XS3',
] as const;

/** G = stałe, A do H = użytkowe wg PN-EN 1991-1-1, dalej suwnice, klimat i wyjątkowe. */
export const ODDZIALYWANIA = [
  'G', 'A', 'B', 'C', 'D', 'E', 'F', 'Gp', 'H', 'suwnica', 'snieg', 'sniegGory', 'wiatr', 'temperatura', 'wyjatkowe',
] as const;

export const zPodpora = z.object({
  id,
  x: nieujemna,
  rodzaj: z.enum(['przegubowa', 'utwierdzenie']),
  /** Czy podpora blokuje obrót belki wokół jej osi podłużnej. */
  blokujeSkrecanie: z.boolean(),
  /** Szerokość podparcia wzdłuż belki, mm. */
  szerokosc: nieujemna,
  /** Wymuszone osiadanie w dół, mm. */
  osiadanie: z.number(),
});

export const zPrzekroj = z.discriminatedUnion('ksztalt', [
  z.object({ ksztalt: z.literal('prostokat'), b: dodatnia, h: dodatnia }),
  z.object({
    ksztalt: z.literal('teowy'),
    /** Szerokość środnika. */
    bw: dodatnia,
    h: dodatnia,
    /** Szerokość współpracująca półki. */
    bf: dodatnia,
    hf: dodatnia,
    /** Gdzie leży półka. */
    polka: z.enum(['gora', 'dol']),
  }),
]);

export const zGrupaPretow = z.object({
  id,
  polozenie: z.enum(['dol', 'gora', 'bok']),
  /** Numer warstwy od krawędzi, 1 = najbliżej. Dla 'bok' bez znaczenia. */
  warstwa: z.number().int().min(1).max(4),
  /** Liczba prętów. Dla 'bok' łącznie na obu ścianach, parzysta. */
  liczba: z.number().int().min(1).max(20),
  srednica: dodatnia,
  odX: nieujemna,
  doX: dodatnia,
});

export const zStrefaStrzemion = z.object({
  id,
  odX: nieujemna,
  doX: dodatnia,
  srednica: dodatnia,
  /** Liczba ramion przenoszących ścinanie. */
  ramiona: z.number().int().min(2).max(6),
  rozstaw: dodatnia,
});

const obcBaza = { id, nazwa: z.string().max(80), dzialanie: z.enum(ODDZIALYWANIA) };

export const zObciazenie = z.discriminatedUnion('rodzaj', [
  z.object({
    ...obcBaza,
    rodzaj: z.literal('sila'),
    x: nieujemna,
    /** kN, dodatnia w dół. */
    P: z.number(),
    /** Przesunięcie linii działania od osi belki, mm. Daje moment skręcający P·e. */
    mimosrod: z.number(),
  }),
  z.object({
    ...obcBaza,
    rodzaj: z.literal('liniowe'),
    x1: nieujemna,
    x2: dodatnia,
    /** kN/m na początku i na końcu odcinka, liniowo pomiędzy. */
    q1: z.number(),
    q2: z.number(),
    mimosrod: z.number(),
  }),
  z.object({
    ...obcBaza,
    rodzaj: z.literal('moment'),
    x: nieujemna,
    /** kNm, dodatni zgodnie z ruchem wskazówek zegara (skok M w górę przy przejściu w prawo). */
    M: z.number(),
  }),
  z.object({
    ...obcBaza,
    rodzaj: z.literal('skrecajacy'),
    x: nieujemna,
    /** kNm. */
    T: z.number(),
  }),
  z.object({
    ...obcBaza,
    rodzaj: z.literal('skrecajace_liniowe'),
    x1: nieujemna,
    x2: dodatnia,
    /** kNm/m. */
    t1: z.number(),
    t2: z.number(),
  }),
  z.object({
    ...obcBaza,
    rodzaj: z.literal('pojazd'),
    /** Położenie pierwszej osi, m. */
    x: z.number(),
    /** Osie: odległość od pierwszej osi w m i nacisk w kN. */
    osie: z.array(z.object({ dx: nieujemna, P: dodatnia })).min(1).max(8),
    /** Czy obwiednia ma uwzględnić przejazd po całej belce. */
    przejazd: z.boolean(),
  }),
  z.object({
    ...obcBaza,
    rodzaj: z.literal('temperatura'),
    /** Różnica temperatur góra minus dół, °C. */
    roznica: z.number(),
  }),
]);

/** Współczynniki obliczeniowe. Wartości domyślne to załącznik krajowy PL, użytkownik może je zmienić. */
export const zParametry = z.object({
  gammaC: dodatnia,
  gammaS: dodatnia,
  alfaCC: dodatnia,
  alfaCT: dodatnia,
  cotThetaMin: dodatnia,
  cotThetaMax: dodatnia,
  /** null = program dobiera najkorzystniejszy kąt w podanych granicach. */
  cotTheta: dodatnia.nullable(),
  /** Reguła kombinacji podstawowej PN-EN 1990. */
  kombinacja: z.enum(['6.10', '6.10ab']),
  gammaGsup: dodatnia,
  gammaGinf: dodatnia,
  gammaQ: nieujemna,
  ksi: dodatnia,
  /** Czy obciążenia zmienne układać niekorzystnie przęsłami. */
  szachownica: z.boolean(),
  /** Graniczna szerokość rysy, mm. */
  wMax: dodatnia,
  /** Mianownik granicznego ugięcia L/n. */
  ugiecieGraniczne: dodatnia,
});

export const zProjekt = z.object({
  wersja: z.literal(1),
  nazwa: z.string().min(1).max(120),
  belka: z.object({
    dlugosc: dodatnia.max(60),
    podpory: z.array(zPodpora).min(1).max(8),
  }),
  przekroj: zPrzekroj,
  materialy: z.object({
    beton: z.enum(KLASY_BETONU),
    stalPodluzna: z.enum(GATUNKI_STALI),
    stalStrzemion: z.enum(GATUNKI_STALI),
    /** Największy wymiar kruszywa, mm. */
    kruszywo: dodatnia,
    /** Ciężar objętościowy żelbetu, kN/m³. */
    ciezar: dodatnia,
  }),
  srodowisko: z.object({
    ekspozycja: z.enum(KLASY_EKSPOZYCJI),
    /** Wilgotność względna otoczenia, %. */
    wilgotnosc: z.number().min(20).max(100),
    /** Wiek betonu w chwili obciążenia, dni. */
    wiekObciazenia: dodatnia,
  }),
  zbrojenie: z.object({
    /** Otulina nominalna do strzemienia, mm. */
    otulina: dodatnia,
    prety: z.array(zGrupaPretow).max(24),
    strzemiona: z.array(zStrefaStrzemion).max(12),
  }),
  ciezarWlasny: z.boolean(),
  obciazenia: z.array(zObciazenie).max(40),
  parametry: zParametry,
});

export type Podpora = z.infer<typeof zPodpora>;
export type Przekroj = z.infer<typeof zPrzekroj>;
export type GrupaPretow = z.infer<typeof zGrupaPretow>;
export type StrefaStrzemion = z.infer<typeof zStrefaStrzemion>;
export type Obciazenie = z.infer<typeof zObciazenie>;
export type RodzajObciazenia = Obciazenie['rodzaj'];
export type Parametry = z.infer<typeof zParametry>;
export type Projekt = z.infer<typeof zProjekt>;
export type KlasaBetonu = (typeof KLASY_BETONU)[number];
export type GatunekStali = (typeof GATUNKI_STALI)[number];
export type KlasaEkspozycji = (typeof KLASY_EKSPOZYCJI)[number];
export type IdOddzialywania = (typeof ODDZIALYWANIA)[number];
