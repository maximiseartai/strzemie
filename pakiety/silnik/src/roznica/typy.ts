/** Porównanie z wynikiem z innego programu albo z kartki: o co pytamy, co zakłada cudzy rachunek i co z tego wynika. */

import type { KlasaBetonu } from '../schemat.ts';

/** M, V i R w kNm i kN, `As` to potrzebne pole prętów w cm², `MRd` nośność na zginanie w kNm, ugięcie i rysa w mm. */
export type WielkoscWyniku = 'M' | 'V' | 'R' | 'As' | 'MRd' | 'ugiecie' | 'rysa';

/** `nr` liczy od zera: części belki między podporami razem ze wspornikami albo podpory, od lewej. */
export interface MiejsceWyniku {
  rodzaj: 'przeslo' | 'podpora';
  nr: number;
  /** Dokładne miejsce odczytu, m, gdy liczba pochodzi z tabeli. Brak = największa wartość w tym przęśle albo wartość w osi podpory. */
  x?: number;
}

export interface PytanieOWynik {
  wielkosc: WielkoscWyniku;
  miejsce: MiejsceWyniku;
}

export interface CudzaLiczba extends PytanieOWynik {
  wartosc: number;
  /** Połowa ostatniej wpisanej cyfry: 165 ma 0,5, a 12,86 ma 0,005. */
  dokladnosc: number;
}

/** Czym cudzy rachunek różni się od Strzemienia. Puste = niczym. */
export interface Zalozenia {
  /** `6.10b` to sama ta reguła, bez 6.10a. */
  kombinacja?: '6.10' | '6.10ab' | '6.10b';
  bezCiezaru?: true;
  bezWspolczynnikow?: true;
  /** Obciążenie zmienne stoi na całej belce, a nie tam, gdzie szkodzi. */
  calaBelka?: true;
  /** Ciężar liczony osobno w każdym przęśle: tam, gdzie pomaga, z mniejszym współczynnikiem. */
  ciezarPrzeslami?: true;
  /** `sztywne` = podpory sprężyste liczone jak zwykłe, liczba = sztywność podpór środkowych, kN/m. */
  podpory?: 'sztywne' | number;
  /**
   * Skąd wziął się moment nad podporą pośrednią, 5.3.2.2: z osi, z lica albo ze szczytu mniejszego o F·t/8. Brak = tak, jak liczy ta belka, a to
   * zależy od tego, czy jest zespolona z podporą.
   */
  nadPodpora?: 'os' | 'lico' | 'szczyt';
  /** O tyle metrów od największej wartości odczytano wynik, w prawo dodatnie. */
  obok?: number;
  /** Otulina, z której wychodzi cudza wysokość użyteczna, mm. */
  otulina?: number;
  /** Potrzebne zbrojenie policzone tak, jakby wszystkie pręty zmieściły się w jednym rzędzie. */
  jedenRzad?: true;
  gammaC?: number;
  beton?: KlasaBetonu;
  fyd?: number;
  prostokat?: true;
  bezSciskanych?: true;
  /** Dla nośności: prostokątny wykres naprężeń zamiast parabolicznego. Dla potrzebnego zbrojenia odwrotnie, bo Strzemię liczy je tak jak na zajęciach. */
  innaMetoda?: true;
  /** Ugięcie belki bez rys i pełzania. */
  sprezyste?: 'quasiStala' | 'charakterystyczna';
}

export type IdPowodu =
  | 'kombinacja' | 'ciezar' | 'wspolczynniki' | 'uklady' | 'ciezarPrzeslami' | 'podpory' | 'nadPodpora' | 'obok' | 'otulina' | 'gammaC' | 'beton' | 'fyd'
  | 'prostokat' | 'sciskane' | 'metoda' | 'sprezyste' | 'jednostka' | 'dziesiec' | 'zaokraglenie' | 'znak';
