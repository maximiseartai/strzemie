/**
 * Przebieg zniszczenia: jak belka rozpada się po wyczerpaniu nośności. Zawsze wyliczany z modelu i próby, nigdy nie zapisywany.
 *
 * Jednostki: położenia i wymiary w m, kąty w rad, czas w s, masy w kg, energie w J. Osie jak w `schemat.ts`: x w prawo, y w górę
 * od spodu belki, z w poprzek. Obrót w płaszczyźnie belki jest dodatni przeciwnie do ruchu wskazówek, skręcenie jak `katSkrecenia`.
 *
 * Czas jest prawdziwy. Zwolnione tempo to sprawa wyświetlania.
 */

/** Co puściło. To ono decyduje o wyglądzie i tempie. */
export type Mechanizm =
  /** Pręty płynęły, potem beton się pokruszył. */
  | 'zginanie'
  /** Prętów jest za mało: jedna rysa i zerwane pręty. */
  | 'zerwaniePretow'
  /** Prętów jest za dużo: beton kruszy się nagle, zanim stal popłynie. */
  | 'wykruszenie'
  | 'scinanieBezStrzemion'
  | 'scinanieZeStrzemionami'
  | 'skrecanie'
  /** Rysa trafiła na przekrój bez prętów. */
  | 'pekniecieBezPretow';

export type Uklad = 'swobodna' | 'wspornik' | 'ciagla';

export interface OpcjeRuchu {
  /** Obciążenie, pod którym belka pęka, jako krotność obecnego. Domyślnie najmniejsze, które ją zawala, zaczynając 5% ponad nośność z próby. */
  mnoznik?: number;
  /**
   * `ciezar` = obciążenie to przedmioty, które spadają razem z belką. `silownik` = prasa z laboratorium: tłok zsuwa się powoli
   * ze stałą prędkością, a jego siła znika, gdy belka ucieknie spod niego o `suwSilownika`.
   */
  obciazenie?: 'ciezar' | 'silownik';
  suwSilownika?: number;
  /** m/s. */
  predkoscSilownika?: number;
  /** Odległość od spodu belki do podłogi. */
  podloga?: number;
  /** Krok całkowania. Domyślnie dobrany do wysokości belki. */
  krok?: number;
  /** Najdłuższy badany czas. */
  czasMaks?: number;
}

/**
 * Jedna sztywna część belki. Punkt p prostej belki trafia w `srodek + (dx, dy) + R(obrot)·(p - srodek)`. W pierwszej klatce część jest już
 * obrócona tak, jak ugięła się belka, a wygięcie względem tej prostej podaje `ksztaltyCzesci`.
 */
export interface Czesc {
  odX: number;
  doX: number;
  /** Gdzie zaczyna się i kończy beton, gdy na tym końcu nic nie pękło. Przy połączeniu o pół szczeliny bliżej, poza tym jak wyżej. */
  odBetonu: number;
  doBetonu: number;
  /** Masa betonu i osobno obciążenia, które na niej leży. */
  masa: number;
  masaObciazenia: number;
  /** Środek masy razem z obciążeniem, przed ruchem. */
  srodek: { x: number; y: number };
  /** Pęknięcie na lewym i prawym końcu, indeks w `pekniecia`. null = koniec belki albo połączenie. */
  lewe: number | null;
  prawe: number | null;
  /** Połączona z utwierdzeniem, więc się nie rusza. */
  nieruchoma: boolean;
  /** Klatki po kolei: dx, dy, obrót, skręcenie. */
  ruch: Float64Array;
  /** Jaka część wygięcia i skręcenia sprzed zniszczenia jeszcze została, w każdej klatce. Reszta wróciła sprężyście. */
  wygiecie: Float64Array;
}

/** Krawędzie pęknięcia liczy `brzegPekniecia`, więc fizyka i rysunek mają ten sam kształt. */
export interface Pekniecie {
  ksztalt: 'poprzeczne' | 'ukosne' | 'spiralne';
  /** Środek pęknięcia. */
  x: number;
  strona: 'dol' | 'gora';
  /** Zasięg wzdłuż belki: `odX` po stronie rozciąganej, `doX` przy krawędzi ściskanej, także gdy `doX < odX`. Spirala: od i do. */
  odX: number;
  xSrodka: number;
  doX: number;
  /** Poziom prętów, od którego rysa ukośna biegnie wzdłuż nich. Od spodu belki. */
  yPretow: number;
  /** Dokąd odpadła otulina pod oderwanymi prętami. null = nie odpadła. */
  odspojenieDo: number | null;
  skret: 1 | -1;
  /** Beton, który się pokruszył: długość wzdłuż belki i głębokość od krawędzi ściskanej na końcu ruchu. Zero = nic. */
  zmiazdzenie: { dlugosc: number; glebokosc: number };
  /** Naroże odłamane przy skręcaniu: odcinek belki, krawędź i wymiary w przekroju. */
  odprysk: { odX: number; doX: number; bok: 1 | -1; y: number; doZ: number; bokY: number; bokZ: number } | null;
  /** Pęknięcie przy podporze: część, która na niej zostaje, nie traci betonu. */
  naPodporze: 'lewa' | 'prawa' | null;
  /** Wysokość, wokół której pęknięcie się otwiera: tam beton jest jeszcze ściskany. */
  yOsi: number;
  /** Kiedy pęknięcie zaczęło się otwierać. null = belka w tym miejscu wytrzymała. */
  t: number | null;
  /** Największy kąt załamania w tym miejscu na końcu ruchu. */
  kat: number;
  prety: PretWPeknieciu[];
  strzemiona: StrzemieWPeknieciu[];
}

export interface PretWPeknieciu {
  /** Indeksy jak w `model.prety`. */
  grupa: number;
  nr: number;
  y: number;
  z: number;
  srednica: number;
  /** Miejsce, w którym pręt przechodzi przez pęknięcie. */
  x: number;
  /** Długość bez betonu po lewej i prawej stronie pęknięcia. Na niej pręt się wygina. */
  wolny: [number, number];
  /** null = nie zerwał się. */
  tZerwania: number | null;
  /** Koniec, który wyszedł z betonu, i kiedy. Od tej chwili pręt trzyma się już tylko drugiej części. */
  wysuniety: 'lewy' | 'prawy' | null;
  tWysuniecia: number | null;
}

export interface StrzemieWPeknieciu {
  x: number;
  /** Wysokość, na której rysa je przecina. */
  y: number;
  tZerwania: number | null;
}

/** Kawałek betonu. Do chwili `t` jest częścią belki, potem leci, odbija się od podłogi i zostaje. */
export interface Odlamek {
  /** Część, z której odpadł. Do chwili `t` porusza się razem z nią. */
  czesc: number;
  t: number;
  /** Obrys w płaszczyźnie belki i zasięg w poprzek, w położeniu sprzed zniszczenia. */
  obrys: [x: number, y: number][];
  odZ: number;
  doZ: number;
  /** Obrys jest większy niż to, co odpadło: okruch narysowany w miejscu, gdzie belka zostaje cała. */
  okruch: boolean;
  /** Kolejne odcinki lotu. W ostatnim kawałek leży. */
  lot: OdcinekLotu[];
}

export interface OdcinekLotu {
  t: number;
  p: [number, number, number];
  v: [number, number, number];
  /** Przyspieszenie w pionie: -g w locie, 0 gdy leży. */
  a: number;
  /** Oś i kąt obrotu na początku odcinka oraz prędkość obrotu. */
  os: [number, number, number];
  kat: number;
  omega: number;
}

export type RodzajChwili =
  | 'pekniecie' | 'zmiazdzenie' | 'zerwaniePreta' | 'zerwanieStrzemienia' | 'kolejnyPrzegub' | 'odpadaBeton' | 'zsuniecie' | 'uderzenie' | 'spoczynek';

export interface Chwila {
  t: number;
  rodzaj: RodzajChwili;
  x: number;
  opis: string;
}

/** Przegub, łyżwa albo teleskop między dwiema częściami. */
export interface PolaczenieCzesci {
  id: string;
  x: number;
  /** Szczelina w betonie, m. */
  od: number;
  do: number;
  /** Indeksy części. */
  lewa: number;
  prawa: number;
}

/** Podpora, która rusza się po pęknięciu: ugięta sprężyna albo wózek łyżwy. */
export interface RuchPodpory {
  id: string;
  /** Jak nisko jest w każdej klatce, m, względem położenia bez obciążenia. */
  opadla: Float64Array;
}

/** Wynik `ruchZniszczenia`. */
export interface PrzebiegZniszczenia {
  mechanizm: Mechanizm;
  uklad: Uklad;
  /** Miejsce, w którym zaczęło się zniszczenie: to samo co `proba.zniszczenie.x`. */
  x: number;
  mnoznik: number;
  /** Fałsz, gdy pod podanym obciążeniem belka popękała i ugięła się, ale jeszcze wisi. */
  zawalona: boolean;
  krok: number;
  /** Odstęp klatek i ich liczba. Ostatnia klatka to stan, w którym wszystko leży. */
  dt: number;
  klatki: number;
  /** Chwila, w której belka i odłamki znieruchomiały. */
  czas: number;
  podloga: number;
  czesci: Czesc[];
  pekniecia: Pekniecie[];
  polaczenia: PolaczenieCzesci[];
  podpory: RuchPodpory[];
  odlamki: Odlamek[];
  chwile: Chwila[];
  /** Bilans w każdej klatce: ruch, położenie i to, co zmagazynowane sprężyście. Suma może tylko maleć. */
  energia: { ruchu: Float64Array; polozenia: Float64Array; sprezysta: Float64Array };
}
