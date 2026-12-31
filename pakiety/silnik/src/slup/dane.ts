/**
 * Słup żelbetowy: czego potrzebuje norma, żeby go sprawdzić. Skąd wzięły się siły i długość wyboczeniowa, wie dopiero układ, w którym słup stoi.
 *
 * Osie przekroju są te same co w belce: y od `dol` do `gora` na wysokości h, z od `tyl` do `przod` na szerokości b. Kierunek `pion` to
 * zginanie na wysokości h, `bok` na szerokości b. Moment dodatni rozciąga `dol`, a w bok `przod`.
 *
 * Siła podłużna jest tu odwrotnie niż w belce: **ściskanie jest dodatnie**, bo tak pisze się N_Ed słupa. kN, kNm, długości słupa w m,
 * wymiary przekroju w mm.
 */
import { wGranicach } from '../dane/granice.ts';
import { z } from 'zod';
import type { Beton, Stal } from '../materialy.ts';
import type { KlasaTablicy } from '../pozar/tablice.ts';
import type { Plaszczyzna } from '../przekroj/kierunek.ts';
import type { KlasaCementu, Parametry, Projekt } from '../schemat.ts';
import type { KrokZeZrodlem } from '../normy.ts';
import type { Sytuacja } from '../wyniki.ts';

const liczba = (min: number) => z.number().int().min(min).max(20);

/** Pręty na obwodzie. Rzędy `dol` i `gora` liczą się razem z narożnymi, a `przod` i `tyl` to pręty między nimi. */
export const zPretySlupa = z.discriminatedUnion('uklad', [
  z.object({
    uklad: z.literal('boki'),
    dol: z.object({ liczba: liczba(2), srednica: wGranicach('srednica') }),
    gora: z.object({ liczba: liczba(2), srednica: wGranicach('srednica') }),
    przod: z.object({ liczba: liczba(0), srednica: wGranicach('srednica') }),
    tyl: z.object({ liczba: liczba(0), srednica: wGranicach('srednica') }),
  }),
  /** Równo na okręgu, pierwszy pręt od strony `dol`. */
  z.object({ uklad: z.literal('okrag'), liczba: z.number().int().min(3).max(60), srednica: wGranicach('srednica') }),
]);
export type PretySlupa = z.infer<typeof zPretySlupa>;

export const zZbrojenieSlupa = z.object({
  /** Otulina nominalna strzemienia, mm. */
  otulina: wGranicach('otulina'),
  /** Brak = 10. */
  odchylkaOtuliny: wGranicach('odchylka').optional(),
  prety: zPretySlupa,
  strzemiona: z.object({
    srednica: wGranicach('srednica'),
    rozstaw: wGranicach('rozstaw'),
    /** Gęściej przy belce, stropie i zakładzie, 9.5.3(4). */
    rozstawPrzyKoncach: wGranicach('rozstaw'),
    /** Długość zagęszczenia od każdego końca, mm. Brak = większy wymiar przekroju. */
    odcinekPrzyKoncach: wGranicach('wymiar').optional(),
    /** Czy pręty między narożami trzymają osobne spinki. */
    spinki: z.boolean(),
  }),
});
export type ZbrojenieSlupa = z.infer<typeof zZbrojenieSlupa>;

export type PrzekrojSlupa = { ksztalt: 'prostokat'; b: number; h: number } | { ksztalt: 'kolo'; srednica: number };

/** Momenty pierwszego rzędu od obciążeń, bez imperfekcji. */
export interface MomentySlupa {
  poczatek: number;
  koniec: number;
  /** Skrajne momenty na długości, gdy coś obciąża słup między końcami. null = moment zmienia się po prostej. */
  miedzy: { min: number; max: number } | null;
}

export interface SilySlupa extends Record<Plaszczyzna, MomentySlupa> {
  N: number;
  T: number;
  /** Największa siła poprzeczna na wysokości słupa, kN. Brak = z różnicy momentów na końcach. */
  V?: Record<Plaszczyzna, number>;
}

export interface ZestawSil extends SilySlupa {
  id: string;
  nazwa: string;
  sytuacja: Sytuacja;
  /** Ten sam słup w kombinacji prawie stałej, do pełzania. null = `opcje.udzialDlugotrwaly`. */
  prawieStale: SilySlupa | null;
}

export interface DaneKierunku {
  /** Długość wyboczeniowa, m. */
  l0: number;
  /** Czy coś innego trzyma górę słupa przed przesunięciem, 5.8.1. */
  stezony: boolean;
  /** Jak nazwać ten kierunek w zdaniu, na przykład „w płaszczyźnie ramy”. */
  nazwa: string;
}

export interface OpcjeSlupa {
  /** Która metoda decyduje o drugim rzędzie. Liczą się zawsze obie. */
  metoda: 'krzywizna' | 'sztywnosc';
  /** `uklad` = przechył jest już w siłach z ramy, więc słup nie dostaje go drugi raz. */
  imperfekcja: 'wzor' | 'uproszczona' | 'uklad';
  /** A = 0,7 i B = 1,1 zamiast wartości z pełzania i zbrojenia, 5.8.3.1(1). */
  przyblizoneAB: boolean;
  /** Udział obciążeń długotrwałych M_0Eqp/M_0Ed tam, gdzie zestaw nie ma kombinacji prawie stałej. */
  udzialDlugotrwaly: number;
  /** φ(∞,t₀) podane wprost. null = z załącznika B. */
  pelzanie: number | null;
}

export const OPCJE_SLUPA: OpcjeSlupa = { metoda: 'krzywizna', imperfekcja: 'wzor', przyblizoneAB: false, udzialDlugotrwaly: 1, pelzanie: null };

export interface DaneSlupa {
  przekroj: PrzekrojSlupa;
  zbrojenie: ZbrojenieSlupa;
  /** Beton w chwili obciążenia i po 28 dniach. */
  beton: Beton;
  beton28: Beton;
  stal: Stal;
  stalStrzemion: Stal;
  /** mm. */
  kruszywo: number;
  cement: KlasaCementu;
  srodowisko: Projekt['srodowisko'];
  parametry: Parametry;
  /** Wysokość słupa między węzłami, m. */
  l: number;
  kierunki: Record<Plaszczyzna, DaneKierunku>;
  zestawy: readonly ZestawSil[];
  opcje: OpcjeSlupa;
  odpornosc?: KlasaTablicy;
}

/** Kroki dotyczące jednej rzeczy. Układ dokłada do nich węzły, pręty i siły do podświetlenia. */
export interface CzescSlupa {
  nazwa: string;
  kroki: KrokZeZrodlem[];
}

export interface RozdzialSlupa {
  id: 'dane' | 'sily' | 'smuklosc' | 'imperfekcje' | 'momenty' | 'zbrojenie' | 'nosnosc' | 'ukosne' | 'scinanie' | 'skrecanie' | 'rysy' | 'konstrukcja' | 'pozar';
  tytul: string;
  /** Dlaczego rozdział jest pusty albo niepełny. null = nic nie brakuje. */
  uwaga: string | null;
  czesci: CzescSlupa[];
}
