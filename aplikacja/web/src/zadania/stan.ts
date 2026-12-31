/** Zadanie układane przez wykładowcę i zadanie rozwiązywane przez studenta. Oba zostają w tej przeglądarce i w plikach, nic nie idzie na serwer. */
import { create } from 'zustand';
import { zadanieZTekstu, zapiszZadanie, type Zadanie } from '@strzemie/zadania';
import type { Projekt } from '@strzemie/silnik';
import { nazwaPliku } from '../api/klient.ts';
import { powiadom } from '../api/powiadomienia.tsx';
import type { Zapisano } from '../api/przegladarka.ts';
import { pobierzPlik } from '../api/zapis.ts';
import { useProjekt } from '../stan/projekt.ts';
import { useWidok } from '../stan/widok.ts';
import { zapisPoCiszy } from '../stan/zapis-po-ciszy.ts';
import { noweZadanie } from '@strzemie/edycja/zadanie';
import { element } from '@strzemie/silnik/krotki';
import { kluczOdpowiedzi, najnowsze, poczatekKluczy, type Odpowiedz } from './odpowiedzi.ts';
import { jestZaczete, odczytano, odpowiedziWPamieci, studentWPamieci, ukladaneWPamieci, zapamietaj, type Ukladane, type Zaczete } from './pamiec.ts';

export type { Ukladane } from './pamiec.ts';

export interface Rozwiazywane {
  readonly klucz: string;
  readonly zadanie: Zadanie;
  readonly numer: number | null;
  readonly odpowiedzi: readonly Odpowiedz[];
  readonly podglad: boolean;
}

export type Krok = 'dane' | 'pytania' | 'klucz';

interface Stan {
  tryb: 'start' | 'uklada' | 'rozwiazuje';
  krok: Krok;
  ukladane: Ukladane | null;
  rozwiazywane: Rozwiazywane | null;
  /** Zapisane w tej przeglądarce, od najnowszego. null = jeszcze nie odczytano. */
  zapisane: Ukladane[] | null;
  zaczete: Zaczete[] | null;
}

export const useZadania = create<Stan>(() => ({ tryb: 'start', krok: 'dane', ukladane: null, rozwiazywane: null, zapisane: null, zaczete: null }));

// ---------------------------------------------------------------- pamięć przeglądarki

const zapisUkladanego = zapisPoCiszy<Ukladane>((u) => void zapamietaj(`zadanie ${u.klucz}`, () => ukladaneWPamieci.zapisz(u.klucz, u)), 500);

/** Puste zadanie, w którym nic się jeszcze nie zmienia, nie zajmuje miejsca na liście. */
const jestCoZapisac = (u: Ukladane): boolean => Object.keys(u.zadanie.parametry).length > 0;

useZadania.subscribe((s, przed) => {
  if (s.ukladane?.klucz !== przed.ukladane?.klucz) zapisUkladanego.domknij();

  if (s.ukladane !== przed.ukladane && s.ukladane && jestCoZapisac(s.ukladane)) {
    zapisUkladanego.zaplanuj(s.ukladane);
  }
});

const odNajnowszego = (a: { readonly zmieniono: string }, b: { readonly zmieniono: string }): number => b.zmieniono.localeCompare(a.zmieniono);

async function odczytajZapisane(): Promise<number> {
  const [zadania, studenta] = await Promise.all([ukladaneWPamieci.wszystkie(), studentWPamieci.wszystkie()]);
  const zapisane = (zadania ?? []).map((w) => w.wartosc).toSorted(odNajnowszego);
  const zaczete = (studenta ?? []).map((w) => w.wartosc).filter(jestZaczete).toSorted(odNajnowszego);
  odczytano(zadania !== null && studenta !== null);
  useZadania.setState({ zapisane, zaczete });

  return zapisane.length + zaczete.length;
}

// ---------------------------------------------------------------- wykładowca

/** Otwarcie strony z menu. Bez zapisanych zadań od razu zaczyna się nowe, z belki na ekranie. */
export async function wejdz(): Promise<void> {
  const wolne = () => useZadania.getState().tryb === 'start';
  // W trakcie odczytu mogło przyjść zadanie z linku.
  if (wolne() && (await odczytajZapisane()) === 0 && wolne()) ulozZBelki();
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

type NaLiscie = () => Promise<Zapisano | Zapisano[]>;

async function usunZListy(tytul: string, usun: NaLiscie, przywroc: NaLiscie): Promise<void> {
  await usun();
  void odczytajZapisane();
  powiadom({ tytul: `Usunięto „${tytul}”`, czas: 8000, przycisk: 'Cofnij', onPrzycisk: () => void przywroc().then(odczytajZapisane) });
}

export const usunZapisane = (u: Ukladane): Promise<void> => usunZListy(u.zadanie.tytul, () => ukladaneWPamieci.usun(u.klucz), () => ukladaneWPamieci.zapisz(u.klucz, u));

export async function usunZaczete({ klucz, zadanie }: Zaczete): Promise<void> {
  const [student, liczby] = await Promise.all([studentWPamieci.odczytaj(klucz), odpowiedziWPamieci.wszystkie(poczatekKluczy(klucz))]);

  if (student.stan !== 'jest' || liczby === null) return odczytano(false);

  await usunZListy(
    zadanie.tytul,
    () => Promise.all([studentWPamieci.usun(klucz), ...liczby.map((l) => odpowiedziWPamieci.usun(l.klucz))]),
    () => Promise.all([studentWPamieci.zapisz(klucz, student.wartosc), ...liczby.map((l) => odpowiedziWPamieci.zapisz(l.klucz, l.wartosc))]),
  );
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

const zapamietajNumer = ({ klucz, zadanie, numer }: Rozwiazywane): void => {
  if (numer === null) return;
  const student = { klucz, zadanie, numer, zmieniono: new Date().toISOString(), odpowiedzi: {} };
  void zapamietaj(`numer ${klucz}`, () => studentWPamieci.zapisz(klucz, student));
};

const zapamietajOdpowiedz = (o: Odpowiedz): void => {
  const klucz = kluczOdpowiedzi(o);
  void zapamietaj(klucz, () => odpowiedziWPamieci.zapisz(klucz, o));
};

const PRZED_KAZDA_INNA = 0;

/** To samo zadanie otwarte drugi raz pamięta numer i wpisane liczby. */
export async function rozwiaz(zadanie: Zadanie, nr: number | null): Promise<void> {
  const klucz = `${zadanie.ziarno}:${zadanie.tytul}`;
  const [student, zapisane] = await Promise.all([studentWPamieci.odczytaj(klucz), odpowiedziWPamieci.wszystkie(poczatekKluczy(klucz))]);
  const { rozwiazywane } = useZadania.getState();
  const naEkranie = rozwiazywane?.klucz === klucz && !rozwiazywane.podglad ? rozwiazywane : null;
  const dawny = student.stan === 'jest' ? student.wartosc : null;
  const zDawnegoZapisu = Object.entries(dawny?.odpowiedzi ?? {}).flatMap(([wielkosc, wartosc]) => (dawny?.numer ? [{ zadanie: klucz, numer: dawny.numer, wielkosc, wartosc, belka: null, kiedy: PRZED_KAZDA_INNA }] : []));

  const otwarte: Rozwiazywane = {
    klucz, zadanie, numer: nr ?? naEkranie?.numer ?? dawny?.numer ?? null, podglad: false,
    odpowiedzi: najnowsze(zDawnegoZapisu, (zapisane ?? []).map((w) => w.wartosc), naEkranie?.odpowiedzi ?? []),
  };

  odczytano(student.stan !== 'nieczytelne' && zapisane !== null);
  useZadania.setState({ tryb: 'rozwiazuje', rozwiazywane: otwarte });
  zDawnegoZapisu.forEach(zapamietajOdpowiedz);
  zapamietajNumer(otwarte);
}

export const zobaczJakStudent = (zadanie: Zadanie, numer: number): void => useZadania.setState({ tryb: 'rozwiazuje', rozwiazywane: { klucz: 'podgląd', zadanie, numer, odpowiedzi: [], podglad: true } });

export const wrocDoZaczetego = ({ zadanie, numer }: Zaczete): Promise<void> => rozwiaz(zadanie, numer);

export function zmienNumer(numer: number | null): void {
  const { rozwiazywane } = useZadania.getState();

  if (!rozwiazywane || rozwiazywane.numer === numer) return;
  const nowe = { ...rozwiazywane, numer };
  useZadania.setState({ rozwiazywane: nowe });

  if (!nowe.podglad) zapamietajNumer(nowe);
}

export function odpowiedz({ wielkosc, wartosc, belka }: Pick<Odpowiedz, 'wielkosc' | 'wartosc' | 'belka'>): void {
  const { rozwiazywane } = useZadania.getState();

  if (!rozwiazywane || rozwiazywane.numer === null) return;
  const nowa = { zadanie: rozwiazywane.klucz, numer: rozwiazywane.numer, wielkosc, wartosc, belka, kiedy: Date.now() };
  useZadania.setState({ rozwiazywane: { ...rozwiazywane, odpowiedzi: najnowsze(rozwiazywane.odpowiedzi, [nowa]) } });

  if (!rozwiazywane.podglad) zapamietajOdpowiedz(nowa);
}

export const wrocDoUkladania = (): void => useZadania.setState({ tryb: 'uklada', rozwiazywane: null });
