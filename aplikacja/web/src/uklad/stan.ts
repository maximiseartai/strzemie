/** Co ktoś teraz rysuje i na co patrzy. Nie należy do dokumentu i nie jest zapisywane. */
import { create } from 'zustand';
import type { StanKombinacji } from '@strzemie/silnik';
import type { KombinacjaRamy, Uklad } from '@strzemie/uklady';
import type { IdWidoku } from '../scena/kadr.ts';
import type { Wzgledem } from './kierunki.ts';
import type { IdKierunku, Os, Punkt, Skrzyzowanie } from '@strzemie/edycja/uklad';
import type { OsieKonstrukcyjne } from './osie.ts';
import type { NowaPodpora } from '@strzemie/edycja/podpory';
import type { IdZaczatku } from '@strzemie/edycja/zaczatki';
import type { Pokaz, Wielkosc, Wskazane } from '@strzemie/edycja/obwiednia';
import { przyjmujeSily } from '@strzemie/edycja/wymuszenia';

export type Narzedzie = 'pret' | 'podpora' | 'przegub' | 'sila' | 'rozlozone' | 'moment';

export type Zaznaczenie =
  | { co: 'wezly' | 'prety'; ids: readonly string[] }
  | { co: 'obciazenie' | 'lacznik'; ids: readonly [string] }
  | { co: 'skrzyzowanie'; ids: readonly []; gdzie: Skrzyzowanie };

export type ZamiastWykresow = 'tabela' | 'wyboczenie' | 'nosnosc';

export const GATUNKI_PROFILI = ['235', '275', '355'] as const;

export type GatunekProfili = (typeof GATUNKI_PROFILI)[number];

export type { Pokaz };

/** Schemat, którego już nie ma, i obwiednia, której rama nie ma, ustępują temu, co jest. */
export function coWidac(u: Pick<Uklad, 'obwiednia' | 'przypadki'>, pokaz: Pokaz | null): Pokaz {
  if (typeof pokaz === 'object' && pokaz !== null && u.przypadki.some((p) => p.id === pokaz.schemat)) return pokaz;
  return u.obwiednia ? 'obwiednia' : 'razem';
}

/** Schemat, na który idzie nowe obciążenie: ten, na który ktoś patrzy. Rama bez obwiedni nie dzieli obciążeń na schematy ręką użytkownika. */
export function ogladanySchemat(u: Pick<Uklad, 'obwiednia' | 'przypadki'>): string | undefined {
  const co = coWidac(u, rysowanie().pokaz);

  return typeof co === 'object' ? co.schemat : undefined;
}

export function naKtorySchemat(u: Pick<Uklad, 'obwiednia' | 'przypadki' | 'obciazenia'>): string | undefined {
  const ogladany = ogladanySchemat(u);
  const doSil = u.przypadki.filter((p) => przyjmujeSily(u, p));

  if (doSil.some((p) => p.id === ogladany)) return ogladany;

  return u.obwiednia ? (doSil.find((p) => p.dzialanie !== 'G') ?? doSil.find((p) => !p.ciezarWlasny))?.id : undefined;
}

/** Miejsce, w którym wyląduje koniec pręta, i to, do czego się przyciągnął. */
export interface Cel extends Punkt {
  wezel?: string;
  /** Pręt pod kursorem i część jego długości. */
  pret?: string;
  srodek?: boolean;
  /** Prowadnica, której się trzyma. */
  os?: Os;
  /** Współrzędne wspólne z innym węzłem. */
  rowno?: Partial<Punkt>;
  wzgledem?: Wzgledem;
}

/** Pole z liczbą, które stoi na rysunku. */
export interface Wpis {
  rodzaj: 'dlugosc' | 'miejsce' | 'wymiar' | 'wartosc' | 'rozstaw';
  /** Do którego pola prowadzi Tab. */
  klucz: string;
  x: number;
  y: number;
  /** Tekst na początek: dotychczasowa liczba albo cyfra, która otworzyła pole. */
  tekst: string;
  /** Czy to dotychczasowa liczba, więc pozostawiona bez zmian niczego nie zmienia. */
  bezZmian: boolean;
  jednostka: string;
  nazwa: string;
  zatwierdz: (liczby: number[]) => void;
  readonly czytaj?: (tekst: string) => number[];
  readonly podczas?: (tekst: string) => string;
}

export type SposobKopii = 'przesun' | 'odbij' | 'obroc';

export interface KopiaWReku {
  readonly kawalek: Uklad;
  readonly sposob: SposobKopii;
  readonly razy: number;
  readonly polacz: 'samo' | 'tak' | 'nie';
  readonly osLustra: Os;
  readonly stoi: readonly [number, number] | 'z panelu' | null;
  readonly wpisane: string;
}

interface Rysowanie {
  narzedzie: Narzedzie | null;
  zaznaczone: Zaznaczenie | null;
  readonly kopia: KopiaWReku | null;
  /** Początek pręta, który idzie za kursorem. */
  od: Cel | null;
  cel: Cel | null;
  /** Kursor na rysunku, px. null = poza nim albo palec w górze. */
  kursor: readonly [number, number] | null;
  /** Kierunek ciągniętej siły. */
  strzalka: IdKierunku | null;
  ramka: readonly [number, number, number, number] | null;
  blokada: Os | null;
  /** Na czym ląduje punkt, gdy patrzy się z ukosa. */
  plaszczyzna: Os | null;
  poziom: Punkt;
  /** Pusta kartka nie ma prętów, po których dałoby się poznać kratownicę. */
  kratownica: boolean;
  profil: string | null;
  materialJakRama: boolean;
  osie: OsieKonstrukcyjne | null;
  podpora: NowaPodpora;
  sila: { P: number; kierunek: IdKierunku };
  rozlozone: { q: number; kierunek: IdKierunku };
  moment: number;
  kolory: Wielkosc | null;
  wykres: Wielkosc | null;
  /** null = obwiednia, gdy rama ją ma. */
  pokaz: Pokaz | null;
  /** Z których kombinacji jest obwiednia. */
  stanObwiedni: StanKombinacji;
  zamiastWykresow: ZamiastWykresow | null;
  momentyPlastyczne: Readonly<Record<string, number>>;
  gatunekProfili: GatunekProfili;
  /** Miejsce na wykresie obwiedni pod kursorem albo palcem. null = największa wartość w ramie. */
  wskazane: Wskazane | null;
  /** Kombinacja komórki zestawienia, na której stoi kursor albo fokus. */
  zTabeli: KombinacjaRamy | null;
  widok: IdWidoku | null;
  otwarte: 'ksztalt' | 'prety' | 'obciazenia' | null;
  wpis: Wpis | null;
  /** Ostatni pręt. Dopóki jest świeży, cyfra poprawia jego długość. */
  ostatni: { pret: string; koniec: string; swiezy: boolean; /** Ciąg zamknął się sam, na czymś, co już stało. Kto z przyzwyczajenia naciśnie Esc, nie odkłada wtedy pióra. */ samZamkniety?: boolean } | null;
  /** Powiększenie ugięcia. W trakcie ciągnięcia stoi, więc większe obciążenie zawsze wygląda na większe ugięcie. */
  skala: number;
  /** Coś jest w ręku: węzeł albo koniec pręta. */
  ciagnie: 'wezel' | 'pret' | null;
  /** Gotowa konstrukcja z polami. Pola znikają przy pierwszej zmianie na rysunku. */
  zaczatek: { id: IdZaczatku; wartosci: Record<string, number | string>; uklad: Uklad } | null;
  zapowiedz: Uklad | null;
  /** Pręt, do którego obraz właśnie podjeżdża, zanim otworzy się jak belka. */
  otwierany: string | null;
}

const NA_START: Rysowanie = {
  narzedzie: null, zaznaczone: null, kopia: null, od: null, cel: null, kursor: null, strzalka: null, ramka: null, blokada: null, plaszczyzna: null, poziom: { x: 0, y: 0, z: 0 }, kratownica: false, profil: null, materialJakRama: true, osie: null,
  podpora: { rodzaj: 'przegubowaNieprzesuwna', kat: 0, wBok: false }, sila: { P: 10, kierunek: 'dol' }, rozlozone: { q: 10, kierunek: 'dol' }, moment: 10, kolory: 'M', wykres: null, pokaz: null, stanObwiedni: 'sgn', zamiastWykresow: null, momentyPlastyczne: {}, gatunekProfili: '235', wskazane: null, zTabeli: null, widok: 'bok',
  otwarte: null, wpis: null, ostatni: null, skala: 1, ciagnie: null, zaczatek: null, otwierany: null, zapowiedz: null,
};
/** Obwiednia stoi na jasnych prętach, bo kolor i krzywa mówiłyby dwa razy to samo jedno na drugim. */
export const Z_OBWIEDNIA = { wykres: 'M', kolory: null } as const satisfies Partial<Rysowanie>;
export const useRysowanie = create<Rysowanie>(() => NA_START);
export const rysowanie = (): Rysowanie => useRysowanie.getState();
export const ustaw = (z: Partial<Rysowanie>): void => useRysowanie.setState(z);
/** Skala ugięcia wynika z konstrukcji, a nie z tego, co ktoś robił przed chwilą. */
export const odNowa = (z: Partial<Rysowanie> = {}): void => useRysowanie.setState(({ skala }) => ({ ...NA_START, skala, ...z }));

export const zaznacz = (zaznaczone: Zaznaczenie | null): void => ustaw({ zaznaczone });

export function pokazObciazenie(u: Uklad, id: string): void {
  const { przypadek } = u.obciazenia.find((o) => o.id === id)!;

  ustaw({ zaznaczone: { co: 'obciazenie', ids: [id] }, ...(u.obwiednia && { pokaz: { schemat: przypadek } }) });
}

export const jestZaznaczone = (z: Zaznaczenie | null, co: Zaznaczenie['co'], id: string): boolean => z?.co === co && (z.ids as readonly string[]).includes(id);
/** Kończy ciąg prętów. */
export const odlozPioro = (): void => ustaw({ od: null, cel: null, blokada: null });
