/** To, co oddaje pakiet: schematy na powierzchniach hali i kroki rachunku. */
import type { IdOddzialywania, Krok } from '@strzemie/silnik';

/** Z każdej grupy działa najwyżej jeden schemat naraz i zawsze w całości. */
export type Grupa = 'snieg' | 'wiatr';

/** Kawałek obciążenia ramy o jednym wzorze. */
export interface Pasmo {
  powierzchnia: 'scianaLewa' | 'scianaPrawa' | 'dach';
  /** Pola z rysunków normy, na przykład „G” albo „F i G”. Przy śniegu współczynnik kształtu. */
  pole: string;
  /** m. Na ścianie od ziemi w górę, na dachu od lewego okapu w poziomie. */
  od: number;
  do: number;
  /**
   * kN/m na początku i na końcu, liniowo pomiędzy. Śnieg działa w dół i liczy się na metr rzutu. Wiatr działa prostopadle do powierzchni
   * i liczy się na metr pręta, dodatni pcha ją do środka hali, a ujemny odrywa.
   */
  q1: number;
  q2: number;
}

export interface Schemat {
  /** SN1, SN2, WIATR1... */
  id: string;
  nazwa: string;
  grupa: Grupa;
  dzialanie: Extract<IdOddzialywania, 'snieg' | 'sniegGory' | 'wiatr'>;
  pasma: Pasmo[];
  /** Skąd wzięła się każda liczba w kN/m. */
  kroki: Krok[];
}

export interface Rozdzial {
  tytul: string;
  kroki: Krok[];
}

export type Czesc =
  | { ok: true; schematy: Schemat[]; rozdzialy: Rozdzial[]; /** Czego przy tej hali nie policzono albo co przyjęto. */ uwagi: string[] }
  | { ok: false; /** Dlaczego program tego nie liczy. */ powod: string };
