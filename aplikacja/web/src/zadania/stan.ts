/** Zadanie układane przez wykładowcę i zadanie rozwiązywane przez studenta. Oba zostają w tej przeglądarce i w plikach, nic nie idzie na serwer. */
import { create } from 'zustand';
import { NAJWYZSZY_NUMER, zadanieZDanych, zadanieZTekstu, zapiszZadanie, type Zadanie } from '@strzemie/zadania';
import type { Projekt } from '@strzemie/silnik';
import { nazwaPliku } from '../api/klient.ts';
import { powiadom } from '../api/powiadomienia.tsx';
import { szuflada } from '../api/przegladarka.ts';
import { pobierzPlik } from '../api/zapis.ts';
import { useProjekt } from '../stan/projekt.ts';
import { useWidok } from '../stan/widok.ts';
import { zapisPoCiszy } from '../stan/zapis-po-ciszy.ts';
import { noweZadanie } from '@strzemie/edycja/zadanie';
import { element } from '@strzemie/silnik/krotki';
import { z } from 'zod';

export interface Ukladane {
  klucz: string;
  zadanie: Zadanie;
  /** Numery grupy, która dostaje zadanie teraz. */
  od: number;
  ile: number;
  /** Zadanie w chwili, gdy ostatnio poszły z niego kartki, link albo plik. Zmiana danych po tej chwili zmienia belki ludziom, którzy już je mają. */
  rozdane: Zadanie | null;
  /** ISO 8601. */
  zmieniono: string;
}

export interface Rozwiazywane {
  klucz: string;
  zadanie: Zadanie;
  numer: number | null;
  /** Wpisane liczby po nazwie wielkości. Przy zmianie numeru znikają, bo dotyczyły innej belki. */
  odpowiedzi: Record<string, number>;
}

export type Krok = 'dane' | 'pytania' | 'klucz';

interface Stan {
  tryb: 'start' | 'uklada' | 'rozwiazuje';
  krok: Krok;
  ukladane: Ukladane | null;
  rozwiazywane: Rozwiazywane | null;
  /** Zapisane w tej przeglądarce, od najnowszego. null = jeszcze nie odczytano. */
  zapisane: Ukladane[] | null;
}

export const useZadania = create<Stan>(() => ({ tryb: 'start', krok: 'dane', ukladane: null, rozwiazywane: null, zapisane: null }));

// ---------------------------------------------------------------- pamięć przeglądarki

const zSlownik = z.record(z.string(), z.unknown()).catch({});

const zLiczby = zSlownik.transform((d) => Object.fromEntries(Object.entries(d).flatMap(([klucz, v]) => (typeof v === 'number' ? [[klucz, v]] : []))));

const numer = (v: unknown, domyslnie: number): number => (typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= NAJWYZSZY_NUMER ? v : domyslnie);
const zadanieAlboNull = (d: unknown): Zadanie | null => {
  const w = zadanieZDanych(d);
  return w.ok ? w.zadanie : null;
};

const ukladane = szuflada<Ukladane>('zadania', (surowe) => {
  const d = zSlownik.parse(surowe);
  const zadanie = zadanieAlboNull(d.zadanie);
  if (!zadanie || typeof d.klucz !== 'string') return null;
  return { klucz: d.klucz, zadanie, od: numer(d.od, 1), ile: numer(d.ile, 30), rozdane: d.rozdane ? zadanieAlboNull(d.rozdane) : null, zmieniono: String(d.zmieniono) };
});

const rozwiazywane = szuflada<Rozwiazywane>('rozwiazania', (surowe) => {
  const d = zSlownik.parse(surowe);
  const zadanie = zadanieAlboNull(d.zadanie);
  if (!zadanie || typeof d.klucz !== 'string') return null;
  const odpowiedzi = zLiczby.parse(d.odpowiedzi);
  return { klucz: d.klucz, zadanie, numer: d.numer === null ? null : numer(d.numer, 1), odpowiedzi };
});

const zapisUkladanego = zapisPoCiszy<Ukladane>((u) => void ukladane.zapisz(u.klucz, u), 500);

/** Puste zadanie, w którym nic się jeszcze nie zmienia, nie zajmuje miejsca na liście. */
const jestCoZapisac = (u: Ukladane): boolean => Object.keys(u.zadanie.parametry).length > 0;

useZadania.subscribe((s, przed) => {
  if (s.ukladane?.klucz !== przed.ukladane?.klucz) zapisUkladanego.domknij();

  if (s.ukladane !== przed.ukladane && s.ukladane && jestCoZapisac(s.ukladane)) {
    zapisUkladanego.zaplanuj(s.ukladane);
  }
  if (s.rozwiazywane !== przed.rozwiazywane && s.rozwiazywane) void rozwiazywane.zapisz(s.rozwiazywane.klucz, s.rozwiazywane);
});

async function odczytajZapisane(): Promise<Ukladane[]> {
  const lista = (await ukladane.wszystkie()).map((w) => w.wartosc).sort((a, b) => b.zmieniono.localeCompare(a.zmieniono));
  useZadania.setState({ zapisane: lista });
  return lista;
}

// ---------------------------------------------------------------- wykładowca

/** Otwarcie strony z menu. Bez zapisanych zadań od razu zaczyna się nowe, z belki na ekranie. */
export async function wejdz(): Promise<void> {
  const wolne = () => useZadania.getState().tryb === 'start';
  // W trakcie odczytu mogło przyjść zadanie z linku.
  if (wolne() && (await odczytajZapisane()).length === 0 && wolne()) ulozZBelki();
}

const uklada = (u: Omit<Ukladane, 'zmieniono'>, krok: Krok = 'dane'): void =>
  useZadania.setState({ tryb: 'uklada', krok, ukladane: { ...u, zmieniono: new Date().toISOString() } });

export function ulozZBelki(projekt: Projekt = useProjekt.getState().projekt): void {
  uklada({ klucz: crypto.randomUUID(), zadanie: noweZadanie(projekt, element(crypto.getRandomValues(new Uint32Array(1)), 0) % 1_000_000), od: 1, ile: 30, rozdane: null });
}

export const otworzZapisane = (u: Ukladane): void => useZadania.setState({ tryb: 'uklada', krok: 'dane', ukladane: u });

export function pokazStart(): void {
  useZadania.setState({ tryb: 'start', ukladane: null, rozwiazywane: null });
  void odczytajZapisane();
}

export async function usunZapisane(u: Ukladane): Promise<void> {
  await ukladane.usun(u.klucz);
  void odczytajZapisane();
  powiadom({ tytul: `Usunięto „${u.zadanie.tytul}”`, czas: 8000, przycisk: 'Cofnij', onPrzycisk: () => void ukladane.zapisz(u.klucz, u).then(odczytajZapisane) });
}

export function zmienZadanie(zmiana: (z: Zadanie) => Zadanie): void {
  useZadania.setState((s) => {
    if (!s.ukladane) return s;
    const zadanie = zmiana(s.ukladane.zadanie);
    return zadanie === s.ukladane.zadanie ? s : { ukladane: { ...s.ukladane, zadanie, zmieniono: new Date().toISOString() } };
  });
}

export const zmienNumery = (numery: Partial<Pick<Ukladane, 'od' | 'ile'>>): void =>
  useZadania.setState((s) => (s.ukladane ? { ukladane: { ...s.ukladane, ...numery, zmieniono: new Date().toISOString() } } : s));

/** Kartki, link albo plik poszły do ludzi. Od tej chwili numery znaczą konkretne belki. */
export const rozdano = (): void => useZadania.setState((s) => (s.ukladane ? { ukladane: { ...s.ukladane, rozdane: s.ukladane.zadanie } } : s));

const wyznaczaNumery = ({ wzor, parametry, dane, dopuszczalne, ziarno }: Zadanie): string => JSON.stringify([wzor, parametry, dane, dopuszczalne, ziarno]);
export const zmienionePoRozdaniu = ({ rozdane, zadanie }: Ukladane): boolean => rozdane !== null && rozdane !== zadanie && wyznaczaNumery(rozdane) !== wyznaczaNumery(zadanie);
export const wrocDoRozdanego = (): void => useZadania.setState((s) => (s.ukladane?.rozdane ? { ukladane: { ...s.ukladane, zadanie: s.ukladane.rozdane } } : s));

// ---------------------------------------------------------------- pliki

export const dlaStudenta = (zadanie: Zadanie, nr?: number): Zadanie => ({ ...zadanie, student: nr === undefined ? {} : { numer: nr } });

export function zapiszPlik(zadanie: Zadanie, dopisek = ''): void {
  pobierzPlik(zapiszZadanie(zadanie), 'application/json', nazwaPliku(`${zadanie.tytul}${dopisek}`, 'json'));
}

export async function otworzPlikZadania(plik: File): Promise<void> {
  const w = zadanieZTekstu(await plik.text());
  if (w.ok) await otworzWczytane(w.zadanie);
  else powiadom({ tytul: `Nie można otworzyć pliku „${plik.name}”`, opis: w.powod, czas: 10_000 });
}

/** Plik i link niosą to samo. Student dostaje swoją belkę, a wykładowca wraca do układania. */
export async function otworzWczytane(wczytane: Zadanie): Promise<void> {
  const { student, ...zadanie } = wczytane;
  if (student) await rozwiaz(zadanie, student.numer ?? null);
  else uklada({ klucz: crypto.randomUUID(), zadanie, od: 1, ile: 30, rozdane: null });
  // Dopiero teraz strona, bo pusta zaczęłaby nowe zadanie z belki na ekranie.
  useWidok.setState({ strona: 'zadania' });
}

// ---------------------------------------------------------------- student

/** To samo zadanie otwarte drugi raz pamięta numer i wpisane liczby. */
export async function rozwiaz(zadanie: Zadanie, nr: number | null): Promise<void> {
  const klucz = `${zadanie.ziarno}:${zadanie.tytul}`;
  // Najpierw odczyt: każda zmiana stanu idzie od razu do szuflady, więc pusty początek skasowałby to, co tam leży.
  const dawny = await rozwiazywane.odczytaj(klucz);
  const tenSam = dawny !== null && (nr === null || dawny.numer === nr);
  useZadania.setState({ tryb: 'rozwiazuje', rozwiazywane: tenSam ? { ...dawny, zadanie } : { klucz, zadanie, numer: nr, odpowiedzi: {} } });
}

export const zmienNumer = (nr: number | null): void =>
  useZadania.setState((s) => (s.rozwiazywane && s.rozwiazywane.numer !== nr ? { rozwiazywane: { ...s.rozwiazywane, numer: nr, odpowiedzi: {} } } : s));

export const odpowiedz = (wielkosc: string, wartosc: number | null): void => useZadania.setState((s) => {
  if (!s.rozwiazywane) return s;
  const { [wielkosc]: _, ...reszta } = s.rozwiazywane.odpowiedzi;
  return { rozwiazywane: { ...s.rozwiazywane, odpowiedzi: wartosc === null ? reszta : { ...reszta, [wielkosc]: wartosc } } };
});

export const wrocDoUkladania = (): void => useZadania.setState({ tryb: 'uklada', rozwiazywane: null });
