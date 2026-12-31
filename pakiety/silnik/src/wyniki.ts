/**
 * Typy wyników. Wyniki są zawsze wyliczane z projektu i nigdy nie są edytowane ani zapisywane jako źródło prawdy.
 *
 * Jednostki wyników: x w m, y i z w mm, M i T w kNm, V i siły w kN, naprężenia w MPa, ugięcie i rysa w mm, krzywizna w 1/m.
 * Znaki: naprężenie i odkształcenie dodatnie = rozciąganie. Ugięcie dodatnie = w dół.
 *
 * Pole `bok` opisuje zginanie w bok, czyli to, co widać z góry. Ma te same zasady co pion obrócony o 90°: obciążenie i ugięcie dodatnie
 * ku patrzącemu, moment dodatni rozciąga bliższą mu stronę, V = dM/dx. Siła podłużna N dodatnia = rozciąganie.
 * `null` albo brak pola znaczy: belka nie ma tego kierunku. W belce obróconej wszystkie kierunki są w osiach przekroju.
 *
 * Wszystkie tablice stacyjne mają tę samą długość co `x`. W miejscu skoku siły stacja jest podwojona:
 * dwa kolejne elementy mają to samo x, pierwszy opisuje lewą stronę, drugi prawą.
 */

import type { BrakZrodel, ZrodlaLiczby } from './liczba.ts';
import type { Model } from './model.ts';
import type { SprawdzenieZeZrodlem } from './normy.ts';
import type { AnalizaPozarowa } from './pozar/index.ts';
import type { Przypadek } from './statyka/belka.ts';
import type { UkladZmienny } from './statyka/niezmiennosc.ts';

export type Tablica = Float64Array;

/** Siły w jednym, konkretnym układzie obciążeń. */
export interface SilyWewnetrzne {
  M: Tablica;
  V: Tablica;
  T: Tablica;
  N?: Tablica | null;
  bok?: { M: Tablica; V: Tablica; podatne?: RuchPodpor } | null;
  /** Brak = wszystkie podpory są sztywne. */
  podatne?: RuchPodpor;
}

/** O ile te siły ugięły podpory sprężyste: w dół, m, i na obrót, rad, dodatni w dół w prawo. Po jednej liczbie na podporę, sztywna ma zero. */
export interface RuchPodpor {
  przesuw: Tablica;
  obrot: Tablica;
}

export interface Obwiednia {
  Mmin: Tablica;
  Mmax: Tablica;
  Vmin: Tablica;
  Vmax: Tablica;
  Tmin: Tablica;
  Tmax: Tablica;
  N?: { min: Tablica; max: Tablica } | null;
  bok?: { Mmin: Tablica; Mmax: Tablica; Vmin: Tablica; Vmax: Tablica } | null;
  /** Co się stało z momentami nad podporami pośrednimi: `MminWOsi` to wykres sprzed zmniejszenia. Brak = nie ma czego zmniejszać. */
  nadPodporami?: { MminWOsi: Tablica; podpory: MomentPodpory[] };
}

/** Obliczeniowy moment nad podporą pośrednią, 5.3.2.2(3) i (4). Momenty w kNm bez znaku, wszystkie rozciągają górę belki. */
export interface MomentPodpory {
  idPodpory: string;
  /** Oś i oba lica, m. */
  x: number;
  od: number;
  do: number;
  /** `lico` = belka zespolona z podporą, liczy się moment w licu. `wierzcholek` = belka na niej leży, szczyt maleje o F·t/8. */
  zasada: 'lico' | 'wierzcholek';
  /** Największy moment w osi, z obliczeń na podporze bez szerokości. */
  wOsi: number;
  /** Moment, na który wymiaruje się belkę nad tą podporą. */
  przyjety: number;
  /** Reakcja w układzie, który daje `przyjety`, kN. null = zasada jej nie potrzebuje. */
  reakcja: number | null;
  /** Większy z momentów w obu licach i 65% pełnego utwierdzenia, od którego przyjęty nie może być mniejszy. Podane przy zasadzie `lico`. */
  lico?: number;
  najmniej: number | null;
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
  /** Reakcja w bok, dodatnia przeciw dodatniemu obciążeniu bocznemu, i moment utwierdzenia w bok. */
  bok?: { R: number; M: number } | null;
  /** Reakcja wzdłuż belki, kN, dodatnia przeciw obciążeniu pchającemu w prawo. */
  wzdluz?: number | null;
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
  bok?: { Rmin: number; Rmax: number; Mmin: number; Mmax: number } | null;
  wzdluz?: { min: number; max: number } | null;
}

/**
 * Stan, w którym oglądamy belkę. Każdy odpowiada innemu pytaniu użytkownika:
 * `teraz` = obciążenia dokładnie tak, jak je położono, bez współczynników,
 * `sgn` = kombinacja obliczeniowa, `charakterystyczna` i `quasiStala` = użytkowalność.
 */
export type IdStanu = 'teraz' | 'sgn' | 'charakterystyczna' | 'quasiStala';

/** Pola wzdłuż belki dla jednego stanu. To z nich powstają mapy ciepła i podpowiedzi. */
export interface PolaStanu {
  x: Tablica;
  sily: SilyWewnetrzne;
  /**
   * W stanach użytkowalności nad podporą zespoloną `sily.M` to moment w jej licu, ten sam co w sprawdzeniach. Tu zostaje wykres z osi, z którego
   * jest ugięcie. Brak = nie ma czego zmniejszać.
   */
  nadPodporami?: NonNullable<Obwiednia['nadPodporami']>;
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
  /** Ugięcie w bok, mm, krzywizna w bok, 1/m, i szerokość rys na przedniej i tylnej ścianie, mm. `rysa` to największa ze wszystkich ścian. */
  bok?: { ugiecie: Tablica; krzywizna: Tablica; rysaPrzod: Tablica; rysaTyl: Tablica } | null;
  /**
   * Odkształcenia przekroju, w rysie albo przed zarysowaniem: ε = eps0 + ky·y + kz·z, w promilach, y od spodu i z od osi, mm.
   * Naprężenia na krawędziach obok to wtedy wartości w najbardziej wytężonym narożu.
   */
  plaszczyzna?: { eps0: Tablica; ky: Tablica; kz: Tablica } | null;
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

/**
 * Nośności w bok. `MRd` to nośność przy obecnym kierunku momentu: moment podzielony przez wytężenie. Tak samo liczone są wtedy `MRdDol`,
 * `MRdGora` i `VRd` w `Nosnosci`. Pozostałe są osobne, dla siły czysto bocznej, a jak łączą się z pionowymi, mówi wytężenie.
 */
export interface NosnosciBok {
  MRd: Tablica;
  VRds: Tablica;
  VRdmax: Tablica;
  VRdc: Tablica;
}

export type RodzajWytezenia = 'zginanie' | 'scinanie' | 'skrecanie' | 'scinanieISkrecanie' | 'rysa' | 'ugiecie';

/** Stosunek skutku do nośności lub granicy, 1 = wyczerpanie. `miarodajne` to największe z czterech nośności, bez rys i ugięć. */
export type Wytezenia = Record<RodzajWytezenia, Tablica> & { miarodajne: Tablica };

/** Sytuacja obliczeniowa, 2.4.2.4. Wyjątkowa jest tylko w belce z obciążeniem wyjątkowym i ma mniejsze współczynniki materiałów. */
export type Sytuacja = 'trwala' | 'wyjatkowa';

export type StatusSprawdzenia = 'spelnione' | 'blisko' | 'przekroczone' | 'nieDotyczy';

export interface Sprawdzenie {
  id: string;
  nazwa: string;
  grupa: 'nosnosc' | 'uzytkowalnosc' | 'konstrukcja';
  /** Punkt lub wzór normy, np. "6.2.3 (6.8)". */
  punkt: string;
  wartosc: number;
  granica: number;
  rosnieZObciazeniem: boolean;
  /** Czy wartość ma być nie większa, czy nie mniejsza od granicy. */
  warunek: 'max' | 'min';
  jednostka: string;
  wytezenie: number;
  /** Miejsce miarodajne, m. null gdy sprawdzenie dotyczy całej belki. */
  x: number | null;
  status: StatusSprawdzenia;
  /** Jedno zdanie dla użytkownika. Przy przekroczeniu mówi, co zmienić. */
  opis: string;
  /**
   * Pole projektu, którego użytkownik nie podał, a od którego zależy, czy ten warunek w ogóle go dotyczy. Wynik jest wtedy pytaniem:
   * liczby są prawdziwe, ale `status` nigdy nie jest „przekroczone”, także gdy `wytezenie` przekracza 1.
   */
  przyjete?: string;
  /** Podane, gdy o wyniku decyduje kombinacja z obciążeniem wyjątkowym. */
  sytuacja?: 'wyjatkowa';
}

/** Jeden krok śladu obliczeń, gotowy do notki obliczeniowej. */
export interface Krok {
  symbol: string;
  /** Jak nazywa się ta wielkość. Podana, gdy na ekranie stoi sama nazwa, a `opis` jest w dymku. */
  nazwa?: string;
  opis: string;
  /** LaTeX, wzór ogólny. */
  wzor: string;
  /** LaTeX, wzór z podstawionymi liczbami. */
  podstawienie: string;
  z?: ZrodlaLiczby | BrakZrodel;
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
  /** Od siły bocznej, w poprzek belki od tyłu do przodu. W przekroju z półkami pracuje sam środnik. */
  bok?: { rozklad: { z: number; tau: number }[]; najwieksze: { z: number; tau: number } } | null;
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
  /** Moment w bok, kNm, i siła podłużna, kN. */
  Mbok?: number | null;
  N?: number | null;
  /** Krzywizna w bok, 1/m. */
  krzywiznaBok?: number | null;
  /**
   * Oś obojętna przy zginaniu ukośnym: kąt od poziomu, stopnie, dodatni, gdy oś wznosi się ku patrzącemu, i jej punkt najbliżej środka przekroju.
   * null = cały przekrój jest rozciągany albo ściskany. `beton` powyżej to wtedy rozkład w osi środnika.
   */
  os?: { kat: number; punkt: { y: number; z: number } } | null;
  /** Wszystkie wierzchołki obrysu, bo najbardziej wytężony nie zawsze jest tym najbardziej oczywistym. Epsilon w promilach. */
  naroza?: { y: number; z: number; epsilon: number; sigma: number }[];
}

export interface Uwaga {
  poziom: 'informacja' | 'ostrzezenie' | 'blad';
  /** Ścieżka pola projektu, którego dotyczy, np. "zbrojenie.prety.0". Pusta = cała belka. */
  pole: string;
  tresc: string;
}

export interface Zapas {
  /** 1,37 = wszystkie obciążenia mogą naraz wzrosnąć o 37%. Nieskończoność = belka nie jest obciążona. */
  mnoznik: number;
  /** Id sprawdzenia, które wyczerpie się pierwsze. Puste = belka nie jest obciążona. */
  przyczyna: string;
  x: number;
}

/** Wynik pełnej analizy. */
export interface Analiza {
  /** Stacje wzdłuż belki, m. */
  x: Tablica;
  /** Z obciążeniem wyjątkowym w każdej stacji stoją tu siły i nośności z tej sytuacji, która bardziej wykorzystuje przekrój. */
  sgn: Obwiednia;
  /** Rozszerzona obwiednia momentów po przesunięciu o a_l. */
  sgnPrzesunieta: { Mmin: Tablica; Mmax: Tablica };
  /** Siła poprzeczna porównywana z V_Rd, kN. Blisko podpór mniejsza niż w obwiedni, bo część obciążenia idzie prosto w podporę. */
  VEdMiarodajne: Tablica;
  stany: Record<IdStanu, PolaStanu>;
  nosnosci: Nosnosci;
  /** null = belka nie zgina się w bok. */
  nosnosciBok?: NosnosciBok | null;
  wytezenia: Wytezenia;
  /** Reakcje w konkretnych układach, tych samych co `stany`. Do pokazania na belce, nie do wymiarowania podpór. */
  reakcje: Record<IdStanu, Reakcja[]>;
  /** Reakcje do wymiarowania słupów i ścian. `rownowaga` to EQU: ile belka dociska podporę, gdy jej własny ciężar okaże się mniejszy. */
  obwiednieReakcji: Record<Exclude<IdStanu, 'teraz'> | 'rownowaga', ZakresReakcji[]>;
  sprawdzenia: SprawdzenieZeZrodlem[];
  /**
   * Szybkie oszacowanie: odwrotność największego wytężenia nośności, razem z dociskiem, zakotwieniem i statecznością. Te trzy nie rosną
   * proporcjonalnie do obciążenia, więc dokładny mnożnik podaje `zapasBelki`.
   */
  zapas: Zapas;
  /** Sytuacja, z której pochodzi stan `sgn` i jego wytrzymałości obliczeniowe. Brak = belka ma tylko zwykłą. */
  sytuacjaSgn?: Sytuacja;
  uwagi: Uwaga[];
  /** null = pożar jest wyłączony. Jego sprawdzenia i uwagi są już na listach powyżej. */
  pozar: AnalizaPozarowa | null;
  /**
   * Krzywa nośności każdej sekcji przy sile podłużnej `N`, kN: punkty (moment w pionie, moment w bok), kNm, po kolei dookoła.
   * null = belka nie zgina się ukośnie.
   */
  krzywe?: { sekcja: number; N: number; punkty: [number, number][] }[] | null;
  /** Co przejmuje strop, gdy trzyma belkę z boku: największe obliczeniowe obciążenie boczne, kN/m, i siła skupiona, kN. null = nic. */
  strop?: { q: number; P: number } | null;
}

/** Belka, której nie da się policzyć (na przykład mechanizm), to zwykły wynik z powodem, nie wyjątek. */
export type WynikAnalizy =
  | { ok: true; model: Model; analiza: Analiza; /** Siły z ramy, do której należy belka. Biorą je też ślad obliczeń i zapas. */ zUkladu?: readonly Przypadek[]; pominiete?: readonly Uwaga[] }
  /** `mechanizm` ma belka, która nie stoi: co się w niej rusza i co wystarczy zmienić. */
  | { ok: false; uwagi: Uwaga[]; mechanizm: UkladZmienny | null };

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
  /** null, gdy beton miażdży się, zanim pręty zaczną płynąć. Gdy płyną już w chwili pęknięcia, równe Mcr. */
  My: number | null;
  Mu: number;
  krzywiznaY: number | null;
  krzywiznaU: number;
  postac: 'zmiazdzenie' | 'zerwaniePreta';
  /** Po zarysowaniu przekrój niesie mniej niż tuż przed nim (Mu < Mcr), więc pęka i od razu traci nośność. */
  krucha: boolean;
}
