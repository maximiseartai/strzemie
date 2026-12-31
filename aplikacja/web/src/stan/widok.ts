/** To, na co użytkownik patrzy. Nie wpływa na obliczenia i nie jest zapisywane w projekcie. */
import { create } from 'zustand';
import type { CzescBelki } from '@strzemie/edycja/belka';
import type { IdStanu } from '@strzemie/silnik';
import type { IdWidoku } from '../scena/kadr.ts';
import type { Rzut } from '@strzemie/edycja/kierunki';

export type Zaznaczenie = CzescBelki;

/** Co pokazują kolory na belce 3D. `temperatura` należy do pożaru: razem z nią panel przekroju pokazuje nagrzewanie zamiast naprężeń. */
export type IdMapy = 'brak' | 'wytezenie' | 'ugiecie' | 'betonNaprezenia' | 'stalNaprezenia' | 'rysy' | 'temperatura';

export type Strona =
  | 'belka' | 'nowa' | 'klocki' | 'znajdz' | 'uniesie' | 'prety' | 'algorytm' | 'sprawdzenie' | 'zadania' | 'przemieszczenia' | 'tensor' | 'nacisk' | 'roznica' | 'robot' | 'podciag' | 'wymiana' | 'obrona' | 'agent';
/** `rzut` ma tylko strop, a `klimat` tylko rama. */
export type WidokBelki = '3d' | 'wykresy' | 'proba' | 'obliczenia' | 'rzut' | 'klimat';

export type NaWykresach = 'wykresy' | 'tabela' | 'wplyw';

export type WielkoscWykresu = 'M' | 'V' | 'N' | 'T' | 'ugiecie';
/** Wykres rysowany wprost na bryle. `auto` = moment, gdy belka zgina się też w bok, a w zwykłej belce nic. */
export type WykresNaBelce = 'auto' | 'M' | 'V' | null;

/** Dane belki. Założenia normowe mają własne miejsce, w zakładce Norma. */
export type IdGrupy = 'belka' | 'przekroj' | 'materialy' | 'zbrojenie' | 'obciazenia' | 'zalozenia';
export type GrupaDanych = Exclude<IdGrupy, 'zalozenia'>;

/** Zakładki prawego paska: jak patrzymy na belkę, co jest w środku i według czego liczymy. */
export type Panel = 'widok' | 'przekroj' | 'norma';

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
  naWykresach: NaWykresach;
  /** Co jest rozwinięte obok bryły: lista warunków, jedna grupa danych albo pożar, który ma wiersz dopiero po włączeniu. Nigdy dwie rzeczy naraz. */
  otwarte: 'warunki' | 'pozar' | GrupaDanych | null;
  panel: Panel | null;
  /** Czy lewy pasek jest schowany. Szerokości obu pasków trzyma `powloka/uklad.ts`. */
  lewySchowany: boolean;
  /** Sprawdzenie otwarte w widoku Obliczenia. */
  sprawdzenie: string | null;
  /** Wskazane miejsce na belce, m. Wspólne dla schematu, wykresów, przekroju i 3D. null = nic nie wskazano. */
  x: number | null;
  /** Miejsce, dla którego pokazujemy przekrój, gdy nic nie jest wskazane. Klik przypina, najechanie tylko podgląda. */
  xPrzypiety: number | null;
  stan: IdStanu;
  mapa: IdMapy;
  wykresNaBelce: WykresNaBelce;
  /** Czy ugięcie na bryle jest powiększone. */
  powiekszone: boolean;
  /** Prośba, żeby spojrzeć na bryłę z tej strony. Bryła spełnia ją w najbliższej klatce i kasuje. */
  patrz: IdWidoku | null;
  /** Strona, z której bryła jest teraz widziana. null = ktoś obrócił ją ręką. */
  kierunek: IdWidoku | null;
  /** Z której strony patrzą schemat i wykresy. Liczy się tylko wtedy, gdy belka zgina się też w bok. */
  rzut: Rzut;
  zaznaczenie: Zaznaczenie | null;
  /** Czy belka 3D jest przecięta w miejscu przekroju. */
  ciecie: boolean;
  pekniecie: Pekniecie | null;
  /** Belka zaraz pęknie, a użytkownik ma wskazać gdzie. `x` to miejsce pod kursorem, m. */
  pytanie: { x: number | null } | null;
  notka: boolean;
}

export type SkadPrzyszedl = Pick<StanWidoku, 'strona' | 'widok'>;

export const useWidok = create<StanWidoku>(() => ({
  strona: 'belka',
  widok: '3d',
  naWykresach: 'wykresy',
  otwarte: null,
  panel: null,
  lewySchowany: false,
  sprawdzenie: null,
  x: null,
  xPrzypiety: null,
  stan: 'teraz',
  mapa: 'wytezenie',
  wykresNaBelce: 'auto',
  powiekszone: true,
  patrz: null,
  kierunek: 'start',
  rzut: 'boku',
  zaznaczenie: null,
  ciecie: false,
  pekniecie: null,
  pytanie: null,
  notka: false,
}));

/** Na telefonie pod bryłą jest jedno miejsce, więc otwarcie jednej rzeczy zamyka drugą. */
export const TELEFON = '(max-width: 47.99em)';
const telefon = (): boolean => window.matchMedia(TELEFON).matches;

export const wskazX = (x: number | null): void => useWidok.setState((s) => (s.x === x ? s : { x }));
export const przypnijX = (x: number | null): void => useWidok.setState({ xPrzypiety: x });
/** Samo wyróżnienie, bez otwierania edycji. */
export const zaznacz = (zaznaczenie: Zaznaczenie | null): void => useWidok.setState({ zaznaczenie });

const GRUPA_ELEMENTU: Record<Zaznaczenie['rodzaj'], GrupaDanych> = {
  podpora: 'belka', przegub: 'belka', prety: 'zbrojenie', strzemiona: 'zbrojenie', obciazenie: 'obciazenia',
};

export function otworz(otwarte: StanWidoku['otwarte'], zaznaczenie: Zaznaczenie | null = null): void {
  useWidok.setState((s) => ({
    otwarte, zaznaczenie,
    ...(otwarte === null ? {} : { lewySchowany: false, panel: telefon() ? null : s.panel }),
  }));
}

/** Edycja rzeczy klikniętej na bryle albo na schemacie. */
export const otworzElement = (z: Zaznaczenie): void => otworz(GRUPA_ELEMENTU[z.rodzaj], z);

export const otworzGrupe = (id: IdGrupy): void => (id === 'zalozenia' ? pokazPanel('norma') : otworz(id));

/** Zakładki zmienia się w otwartym pasku, więc wybrane miejsce i przecięcie belki czekają na powrót do przekroju. */
export function pokazPanel(panel: Panel): void {
  // Na telefonie strony z menu zajmują cały ekran, a pasek stoi tylko pod bryłą.
  useWidok.setState({ panel, ...(telefon() ? { otwarte: null, strona: 'belka' as const } : {}) });
}

export function otworzPrzekroj(x: number): void {
  // Kliknięcie trafia w ułamek milimetra, a pole nad rysunkiem pokazuje centymetry.
  useWidok.setState({ x: null, xPrzypiety: Math.round(x * 100) / 100 });
  pokazPanel('przekroj');
}

/** Po schowaniu paska belka znowu jest cała, z najbardziej wytężonym miejscem i bez temperatury, bo suwak minut był w pasku. */
export function zamknijPanel(): void {
  useWidok.setState((s) => ({
    panel: null, ciecie: false, mapa: s.mapa === 'temperatura' ? 'wytezenie' : s.mapa, xPrzypiety: s.panel === 'przekroj' || s.ciecie ? null : s.xPrzypiety,
  }));
}

/** Coś, co widać tylko na bryle, więc razem ze zmianą wraca się do niej. */
export function naBryle(zmiana: Partial<Pick<StanWidoku, 'mapa' | 'wykresNaBelce' | 'powiekszone' | 'patrz'>>): void {
  useWidok.setState({ strona: 'belka', widok: '3d', ...zmiana });
}

export function otworzZakladke(widok: WidokBelki): void {
  useWidok.setState(({ strona, widok: bylo, naWykresach }) => ({
    strona: 'belka', widok, naWykresach: strona === 'belka' && bylo === widok ? 'wykresy' : naWykresach,
  }));
}

export function przelaczNaWykresach(co: Exclude<NaWykresach, 'wykresy'>): void {
  useWidok.setState((s) => ({ x: null, naWykresach: s.naWykresach === co ? 'wykresy' : co }));
}

export const WYMIAROWANIE = 'wymiarowanie';

export function pokazObliczenia(sprawdzenie: string): void {
  useWidok.setState({ strona: 'belka', widok: 'obliczenia', sprawdzenie, otwarte: null, x: null });
}
