/** Kształt pliku `dane.json`. Zapisuje go `weryfikacja/ekran/zbierz.ts`, a czyta ten widok. Różnica to zawsze program / źródło - 1. */
import type { GatunekStali, KlasaBetonu, Parametry, Projekt } from '@strzemie/silnik';

/** Belka ze źródła zapisana najkrócej, jak się da. Projekt buduje z niej `projektBelki`. Wymiary w mm, długości w m, siły w kN. */
export interface OpisBelki {
  L: number;
  b: number;
  h: number;
  polka?: { bf: number; hf: number };
  /** Pole prętów i odległość ich osi od krawędzi. */
  dol: { As: number; a: number };
  gora?: { As: number };
  /** Pole wszystkich ramion i rozstaw. */
  strzemiona?: { Asw: number; s: number };
  beton: KlasaBetonu;
  stal: GatunekStali;
  stalStrzemion?: GatunekStali;
  sily: { x: number; P: number }[];
  parametry?: Partial<Parametry>;
}

export interface Porownanie {
  /** Przykład z książki albo belka z zestawu. */
  opis: string;
  wielkosc: string;
  jednostka: string;
  zrodlo: number;
  program: number;
  roznica: number;
  /** Numer w `zrodla` i strona. */
  skad?: { nr: number; strona: string };
  /** Gdy źródło ma błąd albo liczy inaczej niż norma: co podaje i dlaczego porównujemy z inną liczbą. */
  poprawka?: string;
  belka?: OpisBelki;
  /** Klucz w `projekty`. */
  projekt?: string;
}

/** Wielkości o wspólnym temacie. `srednia` i `najwieksza` to różnice bez znaku. */
export interface Temat {
  nazwa: string;
  liczba: number;
  srednia: number;
  najwieksza: number;
  /** Najmniejsza i największa tolerancja, bo każdy przykład ma własną. */
  tolerancja: [number, number];
  /** Programy, z którymi porównano, z wersjami. */
  biblioteki?: string[];
  /** Wszystkie porównania albo, gdy jest ich za dużo, najgorsze. */
  porownania: Porownanie[];
}

export interface Pominiete { powod: string; liczba: number }

export interface Zrodlo {
  /** Ile przykładów albo belek, nie ile porównanych liczb. */
  liczba: number;
  tematy: Temat[];
  zrodla: { tytul: string; url: string }[];
  pominiete: Pominiete[];
}

export type IdGrupy = 'zginanie' | 'scinanieBezStrzemion' | 'scinanieZeStrzemionami' | 'skrecanie' | 'skrecanieSkrzynki' | 'skrecanieZlozone';

export interface Rozrzut { srednia: number; od: number; do: number }

export interface GrupaBelek {
  id: IdGrupy;
  nazwa: string;
  liczba: number;
  /** Czy na tych belkach wybrano model, więc nie są niezależnym dowodem. */
  wyborModelu: boolean;
  /** Średnia różnica i zakres, w którym mieści się 9 na 10 belek. */
  model: Rozrzut;
  norma: Rozrzut;
}

/** Cechy, po których szukamy podobnych belek. Brak = źródło ich nie podaje. */
export interface Cechy {
  b: number;
  h?: number;
  /** Wysokość od krawędzi ściskanej do osi prętów, mm. */
  d?: number;
  /** Średnia wytrzymałość betonu na walcach, MPa. */
  fc: number;
  /** Pręty rozciągane, a przy skręcaniu wszystkie podłużne, w procentach przekroju. */
  ro?: number;
  /** Smukłość ścinania: M / (V·d). */
  ad?: number;
  /** Strzemiona w procentach betonu, który zszywają. 0 = nie ma ich. */
  row: number;
}

export interface BelkaZbadana {
  id: string;
  /** Oznaczenie z badania. */
  nazwa: string | null;
  /** null = zbiór podaje tylko numer źródła, wtedy podpisujemy zbiór. */
  autor: string | null;
  rok: number | null;
  /** Belki jednej serii są prawie bliźniacze. */
  seria: string;
  zbior: string;
  grupa: IdGrupy;
  /** Siła poprzeczna w kN, moment zginający albo skręcający w kNm. */
  wielkosc: 'V' | 'M' | 'T';
  zmierzone: number;
  model: number;
  norma: number;
  cechy: Cechy;
  /** Jest wtedy, gdy belka z klas i gatunków, które zna program, niszczy się prawie przy tej samej sile. */
  belka?: OpisBelki;
}

/** Miejsce, w którym obliczenie odbiega od pomiaru. */
export interface Pomylka {
  nazwa: string;
  liczba: number;
  /** Jednostka licznika: ile z ilu albo ile belek. */
  zIlu?: number;
  typowa?: number;
  od?: number;
  do?: number;
}

export interface ZnanyBlad {
  tytul: string;
  skutek: string;
  /** Kiedy go znaleziono i kiedy naprawiono, RRRR-MM-DD. */
  znaleziony: string;
  naprawiony: string | null;
}

export interface DaneSprawdzenia {
  silnik: string;
  /** Dzień, w którym wyniki ostatnio się zmieniły, RRRR-MM-DD. */
  data: string;
  /** Tyle na dziesięć belek z laboratoriów ma różnicę najwyżej `blad`. */
  glowne: { naDziesiec: number; blad: number };
  ksiazki: Zrodlo;
  programy: Zrodlo;
  laboratoria: {
    grupy: GrupaBelek[];
    zbiory: Record<string, { tytul: string; autorzy: string; rok: number; url: string; licencja: string }>;
    pominiete: Pominiete[];
    belki: BelkaZbadana[];
  };
  pomylki: Pomylka[];
  znaneBledy: ZnanyBlad[];
  projekty: Record<string, Projekt>;
}
