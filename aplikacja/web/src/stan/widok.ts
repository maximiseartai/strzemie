/** To, na co użytkownik patrzy. Nie wpływa na obliczenia i nie jest zapisywane w projekcie. */
import { create } from 'zustand';
import type { IdStanu } from '@strzemie/silnik';
import type { Rzut } from './kierunki.ts';

export type Zaznaczenie =
  | { rodzaj: 'obciazenie'; id: string }
  | { rodzaj: 'podpora'; id: string }
  | { rodzaj: 'prety'; id: string }
  | { rodzaj: 'strzemiona'; id: string };

/** Co pokazują kolory na belce 3D. `temperatura` należy do pożaru: razem z nią panel przekroju pokazuje nagrzewanie zamiast naprężeń. */
export type IdMapy = 'brak' | 'wytezenie' | 'ugiecie' | 'betonNaprezenia' | 'stalNaprezenia' | 'rysy' | 'temperatura';

export type Strona = 'belka' | 'uniesie' | 'prety' | 'algorytm' | 'sprawdzenie';
export type WidokBelki = '3d' | 'wykresy' | 'proba' | 'obliczenia';
export type WielkoscWykresu = 'M' | 'V' | 'N' | 'T' | 'ugiecie';
/** Wykres rysowany wprost na bryle. `auto` = moment, gdy belka zgina się też w bok, a w zwykłej belce nic. */
export type WykresNaBelce = 'auto' | 'M' | 'V' | null;

/** Dane belki. Założenia normowe mają własne miejsce, w panelu dla specjalisty. */
export type IdGrupy = 'belka' | 'przekroj' | 'materialy' | 'zbrojenie' | 'obciazenia' | 'zalozenia';
export type GrupaDanych = Exclude<IdGrupy, 'zalozenia'>;

/** Belka pęka pod obecnym obciążeniem. Ustawia to próba do zniszczenia, a pokazuje odpowiedź. */
export interface Pekniecie {
  /** Całe zdanie, na przykład „Belka pęka: beton miażdży się w środku przęsła”. */
  zdanie: string;
  /** null = nie ma czego odtworzyć. */
  odtworz: (() => void) | null;
}

interface StanWidoku {
  strona: Strona;
  widok: WidokBelki;
  /** Co jest rozwinięte obok bryły: lista warunków, jedna grupa danych albo pożar, który ma wiersz dopiero po włączeniu. Nigdy dwie rzeczy naraz. */
  otwarte: 'warunki' | 'pozar' | GrupaDanych | null;
  panel: 'przekroj' | 'specjalista' | null;
  /** Sprawdzenie otwarte w widoku Obliczenia. */
  sprawdzenie: string | null;
  /** Wskazane miejsce na belce, m. Wspólne dla schematu, wykresów, przekroju i 3D. null = nic nie wskazano. */
  x: number | null;
  /** Miejsce, dla którego pokazujemy przekrój, gdy nic nie jest wskazane. Klik przypina, najechanie tylko podgląda. */
  xPrzypiety: number | null;
  stan: IdStanu;
  mapa: IdMapy;
  wykresNaBelce: WykresNaBelce;
  /** Z której strony patrzą schemat i wykresy. Liczy się tylko wtedy, gdy belka zgina się też w bok. */
  rzut: Rzut;
  zaznaczenie: Zaznaczenie | null;
  /** Czy belka 3D jest przecięta w miejscu przekroju. */
  ciecie: boolean;
  pekniecie: Pekniecie | null;
  /** Belka zaraz pęknie, a użytkownik ma wskazać gdzie. `x` to miejsce pod kursorem, m. */
  pytanie: { x: number | null } | null;
}

export const useWidok = create<StanWidoku>(() => ({
  strona: 'belka',
  widok: '3d',
  otwarte: null,
  panel: null,
  sprawdzenie: null,
  x: null,
  xPrzypiety: null,
  stan: 'teraz',
  mapa: 'wytezenie',
  wykresNaBelce: 'auto',
  rzut: 'boku',
  zaznaczenie: null,
  ciecie: false,
  pekniecie: null,
  pytanie: null,
}));

/** Na telefonie pod bryłą jest jedno miejsce, więc otwarcie jednej rzeczy zamyka drugą. */
export const TELEFON = '(max-width: 47.99em)';
const telefon = (): boolean => window.matchMedia(TELEFON).matches;

export const wskazX = (x: number | null): void => useWidok.setState((s) => (s.x === x ? s : { x }));
export const przypnijX = (x: number | null): void => useWidok.setState({ xPrzypiety: x });
/** Samo wyróżnienie, bez otwierania edycji. */
export const zaznacz = (zaznaczenie: Zaznaczenie | null): void => useWidok.setState({ zaznaczenie });

const GRUPA_ELEMENTU: Record<Zaznaczenie['rodzaj'], GrupaDanych> = {
  podpora: 'belka', prety: 'zbrojenie', strzemiona: 'zbrojenie', obciazenie: 'obciazenia',
};

export function otworz(otwarte: StanWidoku['otwarte'], zaznaczenie: Zaznaczenie | null = null): void {
  useWidok.setState((s) => ({ otwarte, zaznaczenie, panel: otwarte !== null && telefon() ? null : s.panel }));
}

/** Edycja rzeczy klikniętej na bryle albo na schemacie. */
export const otworzElement = (z: Zaznaczenie): void => otworz(GRUPA_ELEMENTU[z.rodzaj], z);

export const otworzGrupe = (id: IdGrupy): void => (id === 'zalozenia' ? otworzSpecjaliste() : otworz(id));

export function otworzPrzekroj(x: number): void {
  // Kliknięcie trafia w ułamek milimetra, a pole nad rysunkiem pokazuje centymetry.
  const xPrzypiety = Math.round(x * 100) / 100;
  useWidok.setState((s) => ({ panel: 'przekroj', x: null, xPrzypiety, otwarte: telefon() ? null : s.otwarte }));
}

export function otworzSpecjaliste(): void {
  // Panel leży obok belki, więc ze strony z menu najpierw się do niej wraca.
  useWidok.setState((s) => ({ strona: 'belka', panel: 'specjalista', ciecie: false, otwarte: telefon() ? null : s.otwarte }));
}

/** Zamknięty przekrój wraca do najbardziej wytężonego miejsca, a belka znowu jest cała i bez temperatury, bo suwak minut był w panelu. */
export function zamknijPanel(): void {
  useWidok.setState((s) => (s.panel === 'przekroj'
    ? { panel: null, ciecie: false, xPrzypiety: null, mapa: s.mapa === 'temperatura' ? 'wytezenie' : s.mapa } : { panel: null }));
}

export function pokazObliczenia(sprawdzenie: string): void {
  useWidok.setState({ strona: 'belka', widok: 'obliczenia', sprawdzenie, otwarte: null, x: null });
}
