/**
 * Typy wyników. Wyniki są zawsze wyliczane z projektu i nigdy nie są edytowane ani zapisywane jako źródło prawdy.
 *
 * Jednostki wyników: x w m, y i z w mm, M i T w kNm, V i siły w kN, naprężenia w MPa, ugięcie i rysa w mm, krzywizna w 1/m.
 * Znaki: naprężenie i odkształcenie dodatnie = rozciąganie. Ugięcie dodatnie = w dół.
 *
 * Wszystkie tablice stacyjne mają tę samą długość co `x`. W miejscu skoku siły stacja jest podwojona:
 * dwa kolejne elementy mają to samo x, pierwszy opisuje lewą stronę, drugi prawą.
 */

import type { Model } from './model.ts';

export type Tablica = Float64Array;

/** Siły w jednym, konkretnym układzie obciążeń. */
export interface SilyWewnetrzne {
  M: Tablica;
  V: Tablica;
  T: Tablica;
}

export interface Obwiednia {
  Mmin: Tablica;
  Mmax: Tablica;
  Vmin: Tablica;
  Vmax: Tablica;
  Tmin: Tablica;
  Tmax: Tablica;
}

export interface Reakcja {
  idPodpory: string;
  x: number;
  /** kN, dodatnia w górę. */
  R: number;
  /** kNm, moment utwierdzenia. */
  M: number;
  /** kNm, reakcja skrętna. */
  T: number;
}

/**
 * Stan, w którym oglądamy belkę. Każdy odpowiada innemu pytaniu użytkownika:
 * `teraz` = obciążenia dokładnie tak, jak je położono, bez współczynników,
 * `sgn` = kombinacja obliczeniowa, `charakterystyczna` i `quasiStala` = użytkowalność.
 */
export type IdStanu = 'teraz' | 'sgn' | 'charakterystyczna' | 'quasiStala';

/** Pola wzdłuż belki dla jednego stanu. To z nich powstają mapy ciepła i podpowiedzi. */
export interface PolaStanu {
  sily: SilyWewnetrzne;
  /** 1/m. */
  krzywizna: Tablica;
  ugiecie: Tablica;
  /** 1 = przekrój zarysowany. */
  zarysowany: Uint8Array;
  sigmaBetonuGora: Tablica;
  sigmaBetonuDol: Tablica;
  /** Naprężenie w grupie prętów o tym samym indeksie co `projekt.zbrojenie.prety`. NaN tam, gdzie grupy nie ma. */
  sigmaPretow: Tablica[];
  /** Naprężenie w strzemionach od ścinania i skręcania. NaN poza strefami. */
  sigmaStrzemion: Tablica;
  /** Szerokość rysy prostopadłej, mm. */
  rysa: Tablica;
  /** Rozstaw rys, mm. 0 = brak rys. */
  rozstawRys: Tablica;
}

/** Nośności wzdłuż belki, zawsze dodatnie. */
export interface Nosnosci {
  /** Przy rozciąganiu dołu. */
  MRdDol: Tablica;
  /** Przy rozciąganiu góry. */
  MRdGora: Tablica;
  VRdc: Tablica;
  VRds: Tablica;
  VRdmax: Tablica;
  /** Miarodajna nośność na ścinanie. */
  VRd: Tablica;
  cotTheta: Tablica;
  TRdc: Tablica;
  TRdmax: Tablica;
  /** Miarodajna nośność na samo skręcanie. */
  TRd: Tablica;
}

export type RodzajWytezenia = 'zginanie' | 'scinanie' | 'skrecanie' | 'scinanieISkrecanie' | 'rysa' | 'ugiecie';

/** Stosunek skutku do nośności lub granicy, 1 = wyczerpanie. `miarodajne` to największe z czterech nośności, bez rys i ugięć. */
export type Wytezenia = Record<RodzajWytezenia, Tablica> & { miarodajne: Tablica };

export type StatusSprawdzenia = 'spelnione' | 'blisko' | 'przekroczone' | 'nieDotyczy';

export interface Sprawdzenie {
  id: string;
  nazwa: string;
  grupa: 'nosnosc' | 'uzytkowalnosc' | 'konstrukcja';
  /** Punkt lub wzór normy, np. "6.2.3 (6.8)". */
  punkt: string;
  wartosc: number;
  granica: number;
  /** Czy wartość ma być nie większa, czy nie mniejsza od granicy. */
  warunek: 'max' | 'min';
  jednostka: string;
  wytezenie: number;
  /** Miejsce miarodajne, m. null gdy sprawdzenie dotyczy całej belki. */
  x: number | null;
  status: StatusSprawdzenia;
  /** Jedno zdanie dla użytkownika. Przy przekroczeniu mówi, co zmienić. */
  opis: string;
}

/** Jeden krok śladu obliczeń, gotowy do notki obliczeniowej. */
export interface Krok {
  symbol: string;
  opis: string;
  /** LaTeX, wzór ogólny. */
  wzor: string;
  /** LaTeX, wzór z podstawionymi liczbami. */
  podstawienie: string;
  wynik: number;
  jednostka: string;
  punkt: string;
}

export interface StanPreta {
  idGrupy: string;
  /** Numer pręta w grupie. */
  nr: number;
  y: number;
  z: number;
  srednica: number;
  /** Promile. */
  epsilon: number;
  sigma: number;
  /** kN, dodatnia = rozciąganie. */
  sila: number;
  stan: 'rozciagany' | 'sciskany' | 'uplastyczniony' | 'zerwany';
}

/** Pełny obraz jednego przekroju. Liczony na żądanie dla miejsca wskazanego przez użytkownika. */
export interface StanPrzekroju {
  x: number;
  M: number;
  zarysowany: boolean;
  /** Położenie osi obojętnej od spodu, mm. null = przekrój bez osi obojętnej wewnątrz. */
  yOsi: number | null;
  /** 1/m. */
  krzywizna: number;
  /** Rozkład po wysokości betonu, od spodu do góry. Epsilon w promilach. */
  beton: { y: number; epsilon: number; sigma: number }[];
  prety: StanPreta[];
  /** Wypadkowa ściskanego betonu, kN, i jej położenie. */
  silaBetonu: number;
  yBetonu: number;
  /** Ramię sił wewnętrznych, mm. */
  ramie: number;
  /** Wysokość użyteczna, mm: od krawędzi ściskanej do środka głównych prętów rozciąganych. 0 = nie ma ich po tej stronie. */
  d: number;
}

export interface Uwaga {
  poziom: 'informacja' | 'ostrzezenie' | 'blad';
  /** Ścieżka pola projektu, którego dotyczy, np. "zbrojenie.prety.0". Pusta = cała belka. */
  pole: string;
  tresc: string;
}

/** Wynik pełnej analizy. */
export interface Analiza {
  /** Stacje wzdłuż belki, m. */
  x: Tablica;
  sgn: Obwiednia;
  /** Rozszerzona obwiednia momentów po przesunięciu o a_l. */
  sgnPrzesunieta: { Mmin: Tablica; Mmax: Tablica };
  /** Siła poprzeczna porównywana z V_Rd, kN. Blisko podpór mniejsza niż w obwiedni, bo część obciążenia idzie prosto w podporę. */
  VEdMiarodajne: Tablica;
  stany: Record<IdStanu, PolaStanu>;
  nosnosci: Nosnosci;
  wytezenia: Wytezenia;
  reakcje: Record<IdStanu, Reakcja[]>;
  sprawdzenia: Sprawdzenie[];
  /** Mnożnik wszystkich obecnych obciążeń obliczeniowych, przy którym pierwsza nośność się wyczerpie. */
  zapas: { mnoznik: number; przyczyna: RodzajWytezenia; x: number };
  uwagi: Uwaga[];
}

/** Belka, której nie da się policzyć (na przykład mechanizm), to zwykły wynik z powodem, nie wyjątek. */
export type WynikAnalizy =
  | { ok: true; model: Model; analiza: Analiza }
  | { ok: false; uwagi: Uwaga[] };

export type RodzajZdarzenia =
  | 'zarysowanie' | 'uplastycznienie' | 'uplastycznienieGora' | 'rysaUkosna'
  | 'uplastycznienieStrzemion' | 'zmiazdzenie' | 'zerwaniePreta' | 'scinanie' | 'skrecanie' | 'utrataRownowagi';

export interface ZdarzenieProby {
  krok: number;
  mnoznik: number;
  rodzaj: RodzajZdarzenia;
  x: number;
  opis: string;
}

export interface KrokProby {
  mnoznik: number;
  ugiecieMax: number;
  pola: PolaStanu;
}

/** Wirtualna próba: obciążenia rosną proporcjonalnie aż do zniszczenia. */
export interface Proba {
  /** Stacje, m. */
  x: Tablica;
  /** Średnie czy obliczeniowe wytrzymałości. */
  materialy: 'srednie' | 'obliczeniowe';
  kroki: KrokProby[];
  zdarzenia: ZdarzenieProby[];
  mnoznikGraniczny: number;
  postac: RodzajZdarzenia;
}

/** Krzywa moment-krzywizna jednego przekroju. */
export interface KrzywaMK {
  punkty: { krzywizna: number; M: number; epsilonBetonu: number; epsilonStali: number }[];
  Mcr: number;
  My: number;
  Mu: number;
  krzywiznaY: number;
  krzywiznaU: number;
  postac: 'zmiazdzenie' | 'zerwaniePreta';
}
