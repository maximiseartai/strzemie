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
import type { AnalizaPozarowa } from './pozar/index.ts';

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

/** Najmniejsza i największa reakcja jednej podpory. Każda liczba może pochodzić z innego układu obciążeń. Znaki jak w `Reakcja`. */
export interface ZakresReakcji {
  idPodpory: string;
  x: number;
  Rmin: number;
  Rmax: number;
  Mmin: number;
  Mmax: number;
  Tmin: number;
  Tmax: number;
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
  /** 0 = beton cały, 1 = rysa od zginania, 2 = tylko rysa ukośna albo spiralna. */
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
  /** Rozstaw rys ukośnych od ścinania i spiralnych od skręcania, mm, wzdłuż belki. 0 = brak rys. */
  rozstawRysSkosnych: Tablica;
  /** Szerokość rysy ukośnej albo spiralnej, mm. Szacunek: norma nie ma na nią wzoru. */
  rysaSkosna: Tablica;
  /** Oś obojętna od spodu przekroju, mm: w przekroju zarysowanym oś w rysie. NaN, gdy moment jest zerowy albo oś leży poza przekrojem. */
  yOsi: Tablica;
  /** Obrót przekroju wokół osi belki, mrad, dodatni zgodnie z dodatnim obciążeniem skręcającym. Zero na podporach, które go blokują. */
  katSkrecenia: Tablica;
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
  /** Kąt, przy którym policzono T_Rd. Bez skręcania najlepszy dla samego skręcania, a poza tym ten sam co `cotTheta`. */
  cotThetaT: Tablica;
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

/** Naprężenia styczne w przekroju, MPa, bez znaku. */
export interface NaprezeniaStyczne {
  /** Od siły poprzecznej, od spodu do góry. Tam, gdzie wykres skacze, są dwa punkty o tym samym `y`. W półce to średnia po szerokości. */
  rozklad: { y: number; tau: number }[];
  najwieksze: { y: number; tau: number };
  /**
   * Od skręcania: ścianki rur, po których krąży przepływ, w kierunku od `od` do `do`. Skrzynka i prostokąt mają jedną rurę,
   * a przekrój z półkami może mieć ich kilka. Puste, gdy nic nie skręca przekroju.
   */
  skrecanie: {
    rura: number;
    od: { y: number; z: number };
    do: { y: number; z: number };
    /** Grubość ścianki, mm. */
    t: number;
    /** Przepływ, N/mm, taki sam na całym obwodzie rury. */
    q: number;
    tau: number;
  }[];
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
  tau: NaprezeniaStyczne;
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
  /** Reakcje w konkretnych układach, tych samych co `stany`. Do pokazania na belce, nie do wymiarowania podpór. */
  reakcje: Record<IdStanu, Reakcja[]>;
  /** Reakcje do wymiarowania słupów i ścian. `rownowaga` to EQU: ile belka dociska podporę, gdy jej własny ciężar okaże się mniejszy. */
  obwiednieReakcji: Record<Exclude<IdStanu, 'teraz'> | 'rownowaga', ZakresReakcji[]>;
  sprawdzenia: Sprawdzenie[];
  /** Mnożnik wszystkich obecnych obciążeń obliczeniowych, przy którym pierwsza nośność się wyczerpie. */
  zapas: { mnoznik: number; przyczyna: RodzajWytezenia; x: number };
  uwagi: Uwaga[];
  /** null = pożar jest wyłączony. Jego sprawdzenia i uwagi są już na listach powyżej. */
  pozar: AnalizaPozarowa | null;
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

/** Miejsce, w którym pręty popłynęły i belka załamuje się jak na zawiasie. */
export interface Przegub {
  /** Przekrój o największej krzywiźnie, m. */
  x: number;
  /** Strona, po której płyną pręty. */
  strona: 'dol' | 'gora';
  /** Odcinek, na którym pręty płyną, m. */
  odX: number;
  doX: number;
  /** Kąt załamania belki na tym odcinku, mrad. */
  obrot: number;
}

/** Rysa w stałym miejscu belki. W próbie tylko się otwiera i wydłuża. Położenie pierwszej wynika z obliczeń, reszty jest schematyczne. */
export interface RysaProby {
  /** Przy krawędzi rozciąganej, a rysa ukośna i spiralna w połowie wysokości, m. */
  x: number;
  strona: 'dol' | 'gora';
  rodzaj: 'glowna' | 'krotka' | 'ukosna' | 'spiralna';
  /** 1 = wznosi się w prawo, -1 = w lewo, 0 = prostopadła do osi. Spirala jest tak opisana na przedniej ścianie. */
  pochylenie: 1 | 0 | -1;
  /** Mnożnik, przy którym się pojawia. */
  mnoznik: number;
}

/**
 * Miejsce i kształt zniszczenia, z którego powstaje rysunek. Położenia wzdłuż belki w m, wymiary w przekroju w mm.
 * `strona` to zawsze strona rozciągana.
 */
export type Zniszczenie =
  /** Beton pokruszony przy krawędzi ściskanej. `dlugosc` jest po obu stronach `x` łącznie, `glebokosc` od krawędzi w głąb. */
  | { rodzaj: 'zmiazdzenie'; x: number; strona: 'dol' | 'gora'; dlugosc: number; glebokosc: number }
  /** Pręty zerwane w jednej szerokiej rysie, która sięga od krawędzi rozciąganej na `wysokoscRysy`. */
  | { rodzaj: 'zerwaniePretow'; x: number; strona: 'dol' | 'gora'; wysokoscRysy: number }
  /** Nic nie przejęło siły z pękniętego betonu, więc jedna rysa rozcięła cały przekrój. */
  | { rodzaj: 'pekniecie'; x: number; strona: 'dol' | 'gora' }
  | {
    rodzaj: 'rysaUkosna';
    /** Koniec rysy przy prętach rozciąganych, bliżej podpory. */
    x1: number;
    /** Przecięcie ze środkiem wysokości. */
    xSrodka: number;
    /** Koniec rysy przy krawędzi ściskanej, bliżej siły. */
    x2: number;
    strona: 'dol' | 'gora';
    /** Po której stronie siły belka się ścięła. */
    stronaSily: 'lewa' | 'prawa';
    /** Prawda, gdy ukośne pasma betonu zmiażdżyły się, zanim strzemiona popłynęły. */
    zmiazdzonePasma: boolean;
    /** Dokąd rysa biegnie dalej wzdłuż prętów i odrywa je od betonu, m. null = strzemiona ją zatrzymały. */
    odspojenieDo: number | null;
  }
  | {
    /** Rysa owija belkę jak śruba na odcinku od `odX` do `doX`. */
    rodzaj: 'rysaSpiralna';
    x: number;
    odX: number;
    doX: number;
    cotTheta: number;
    /** Znak momentu skręcającego. */
    skret: 1 | -1;
    /** Prawda, gdy ukośne pasma betonu zmiażdżyły się, zanim zbrojenie popłynęło. */
    zmiazdzonePasma: boolean;
  };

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
  /** Przeguby plastyczne w chwili zniszczenia, od lewej. */
  przeguby: Przegub[];
  zniszczenie: Zniszczenie;
  /** Wszystkie rysy, które powstały do zniszczenia, od lewej. */
  rysy: RysaProby[];
  /** Największe ugięcie, które zostanie po zdjęciu obciążeń, mm. */
  ugiecieTrwale: number;
  uwagi: Uwaga[];
}

/** Krzywa moment-krzywizna jednego przekroju. */
export interface KrzywaMK {
  punkty: { krzywizna: number; M: number; epsilonBetonu: number; epsilonStali: number }[];
  Mcr: number;
  /** null, gdy beton miażdży się, zanim pręty zaczną płynąć. */
  My: number | null;
  Mu: number;
  krzywiznaY: number | null;
  krzywiznaU: number;
  postac: 'zmiazdzenie' | 'zerwaniePreta';
  /** Po zarysowaniu przekrój niesie mniej niż tuż przed nim (Mu < Mcr), więc pęka i od razu traci nośność. */
  krucha: boolean;
}
