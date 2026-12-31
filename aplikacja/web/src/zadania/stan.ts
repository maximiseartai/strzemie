/** Zadanie układane przez wykładowcę i zadanie rozwiązywane przez studenta. Oba zostają w tej przeglądarce i w plikach, nic nie idzie na serwer. */
import { create } from 'zustand';
import { zadanieZTekstu, zapiszZadanie, type Zadanie } from '@strzemie/zadania';
import type { Projekt } from '@strzemie/silnik';
import { nazwaPliku } from '../api/klient.ts';
import { powiadom } from '../api/powiadomienia.tsx';
import type { Zapisano } from '../api/przegladarka.ts';
import { nazwaKopii, pobierzPlik } from '../api/zapis.ts';
import { zatwierdzPole } from '../stan/niezatwierdzone.ts';
import { useProjekt } from '../stan/projekt.ts';
import { useWidok } from '../stan/widok.ts';
import { zapisPoCiszy } from '../stan/zapis-po-ciszy.ts';
import { noweZadanie } from '@strzemie/edycja/zadanie';
import { element } from '@strzemie/silnik/krotki';
import { kluczOdpowiedzi, najnowsze, poczatekKluczy, type Odpowiedz } from './odpowiedzi.ts';
import { jestZaczete, nieudaneOdpowiedzi, odczytano, odNajnowszego, odpowiedziWPamieci, ponowNieudane, studentWPamieci, ukladaneWPamieci, zapamietaj, type Ukladane, type Zaczete, type ZapisaneUkladane } from './pamiec.ts';
import { dopiszRozdane, teSameRozdane, zInnymiNumerami } from './rozdane.ts';
import { dopiszWersje, najnowszaPo, niezastapione, porzucMoja, toSamoZadanie, zaczynamOd, znamTez } from './wersje.ts';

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
  zInnegoOkna: ZapisaneUkladane | null;
}

export const useZadania = create<Stan>(() => ({ tryb: 'start', krok: 'dane', ukladane: null, rozwiazywane: null, zapisane: null, zaczete: null, zInnegoOkna: null }));

// ---------------------------------------------------------------- pamięć przeglądarki

async function zapiszUkladane(u: Ukladane): Promise<boolean> {
  const { zapisano, zInnegoOkna } = await dopiszWersje(u);
  rozstrzygnij(u.klucz, zInnegoOkna);

  return zapisano;
}

const zapisUkladanego = zapisPoCiszy<Ukladane>((u) => void zapiszUkladane(u), 500);

/** Puste zadanie, w którym nic się jeszcze nie zmienia, nie zajmuje miejsca na liście. */
const jestCoZapisac = (u: Ukladane): boolean => Object.keys(u.zadanie.parametry).length > 0;

let prostoZPamieci: Ukladane | null = null;

useZadania.subscribe((s, przed) => {
  if (s.ukladane?.klucz !== przed.ukladane?.klucz) zapisUkladanego.domknij();

  if (s.ukladane !== przed.ukladane && s.ukladane && s.ukladane !== prostoZPamieci && jestCoZapisac(s.ukladane)) {
    zapisUkladanego.zaplanuj(s.ukladane);
  }
});

function rozstrzygnij(klucz: string, inne: readonly ZapisaneUkladane[]): void {
  const { ukladane } = useZadania.getState();

  if (ukladane?.klucz !== klucz) return;
  const takieSame = inne.filter((inna) => toSamoZadanie(ukladane, inna));
  takieSame.forEach(znamTez);
  const rozdane = takieSame.reduce<Ukladane['rozdane']>((razem, inna) => dopiszRozdane(inna.rozdane, razem), ukladane.rozdane);

  if (!teSameRozdane(rozdane, ukladane.rozdane)) useZadania.setState({ ukladane: { ...ukladane, rozdane } });
  useZadania.setState({ zInnegoOkna: inne.find((inna) => !takieSame.includes(inna)) ?? null });
}

const zRozdanymiZObu = (u: Ukladane, druga: Ukladane): Ukladane => ({ ...u, rozdane: dopiszRozdane(druga.rozdane, u.rozdane), zmieniono: new Date().toISOString() });

export type Wybor = 'moja' | 'z innego okna' | 'obie';

export async function wybierzWersje(wybor: Wybor): Promise<void> {
  const { ukladane, zInnegoOkna } = useZadania.getState();

  if (!ukladane || !zInnegoOkna) return;

  if (wybor === 'obie') {
    const kopia = { ...zRozdanymiZObu(ukladane, zInnegoOkna), klucz: crypto.randomUUID(), zadanie: { ...ukladane.zadanie, tytul: nazwaKopii(ukladane.zadanie.tytul) } };
    prostoZPamieci = kopia;
    useZadania.setState({ ukladane: kopia, zInnegoOkna: null });

    if (await zapiszUkladane(kopia)) await porzucMoja(ukladane.klucz);

    return;
  }

  const druga = wybor === 'moja' ? zInnegoOkna : await najnowszaPo(zInnegoOkna);
  znamTez(druga);
  const zostaje = ({ zadanie, od, ile }: Ukladane): void => useZadania.setState((s) => (s.ukladane?.klucz === ukladane.klucz ? { ukladane: { ...zRozdanymiZObu(s.ukladane, druga), zadanie, od, ile }, zInnegoOkna: null } : s));
  zostaje(wybor === 'moja' ? ukladane : druga);
  zapisUkladanego.domknij();

  if (wybor === 'z innego okna') powiadom({ tytul: 'Zadanie jest teraz takie jak w drugim oknie', czas: 20_000, przycisk: 'Wróć do mojej', onPrzycisk: () => zostaje(ukladane) });
}

async function odczytajZapisane(): Promise<number> {
  const [zadania, studenta] = await Promise.all([ukladaneWPamieci.wszystkie(), studentWPamieci.wszystkie()]);
  const zapisane = [...Map.groupBy((zadania ?? []).map((w) => w.wartosc), (w) => w.klucz).values()].flatMap((wersje) => niezastapione(wersje).slice(0, 1)).toSorted(odNajnowszego);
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

function uklada(u: Omit<Ukladane, 'zmieniono'>): void {
  zatwierdzPole();
  useZadania.setState({ tryb: 'uklada', krok: 'dane', ukladane: { ...u, zmieniono: new Date().toISOString() }, zInnegoOkna: null });
}

export function ulozZBelki(projekt: Projekt = useProjekt.getState().projekt): void {
  uklada({ klucz: crypto.randomUUID(), zadanie: noweZadanie(projekt, element(crypto.getRandomValues(new Uint32Array(1)), 0) % 1_000_000), od: 1, ile: 30, rozdane: [] });
}

export async function otworzZapisane({ klucz }: Pick<Ukladane, 'klucz'>): Promise<void> {
  const wPamieci = await ukladaneWPamieci.wszystkie(klucz);
  odczytano(wPamieci !== null);

  if (wPamieci === null || useZadania.getState().tryb !== 'start') return;
  const [najnowsza, ...inne] = niezastapione(wPamieci.map((w) => w.wartosc));

  if (najnowsza) {
    zaczynamOd(najnowsza);
    prostoZPamieci = najnowsza;
    useZadania.setState({ tryb: 'uklada', krok: 'dane', ukladane: najnowsza });
    rozstrzygnij(klucz, inne);
  } else {
    powiadom({ tytul: 'Tego zadania już nie ma', opis: 'Usunięto je w innym oknie.' });
    void odczytajZapisane();
  }
}

export function pokazStart(): void {
  useZadania.setState({ tryb: 'start', ukladane: null, rozwiazywane: null, zInnegoOkna: null });
  void odczytajZapisane();
}

type NaLiscie = () => Promise<Zapisano | Zapisano[]>;

async function usunZListy(tytul: string, usun: NaLiscie, przywroc: NaLiscie): Promise<void> {
  await usun();
  void ponowNieudane().then(odczytajZapisane);
  powiadom({ tytul: `Usunięto „${tytul}”`, czas: 8000, przycisk: 'Cofnij', onPrzycisk: () => void przywroc().then(odczytajZapisane) });
}

export async function usunZapisane({ klucz, zadanie }: Ukladane): Promise<void> {
  const wersje = await ukladaneWPamieci.wszystkie(klucz);

  if (wersje === null) return odczytano(false);

  if (wersje.length === 0) return void odczytajZapisane();

  await usunZListy(
    zadanie.tytul,
    () => Promise.all(wersje.map((w) => ukladaneWPamieci.usun(w.klucz))),
    () => Promise.all(wersje.map((w) => ukladaneWPamieci.zapisz(w.klucz, w.wartosc))),
  );
}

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
export const rozdano = (): void => useZadania.setState((s) => (s.ukladane ? { ukladane: { ...s.ukladane, rozdane: dopiszRozdane(s.ukladane.rozdane, [s.ukladane.zadanie]) } } : s));

export type RozdaneInaczej = 'nikt nie ma tych danych' | 'część ma inne dane';

export function rozdaneInaczej({ rozdane, zadanie }: Ukladane): RozdaneInaczej | null {
  const inne = zInnymiNumerami(rozdane, zadanie).length;

  if (inne === 0) return null;

  return inne === rozdane.length ? 'nikt nie ma tych danych' : 'część ma inne dane';
}

export const wrocDoRozdanego = (): void => useZadania.setState((s) => {
  const ostatnie = s.ukladane?.rozdane.at(-1);

  return s.ukladane && ostatnie ? { ukladane: { ...s.ukladane, zadanie: ostatnie } } : s;
});

export const wszyscyMajaTeDane = (): void => useZadania.setState((s) => (s.ukladane ? { ukladane: { ...s.ukladane, rozdane: [s.ukladane.zadanie] } } : s));

// ---------------------------------------------------------------- pliki

export const dlaStudenta = (zadanie: Zadanie, nr?: number): Zadanie => ({ ...zadanie, student: nr === undefined ? {} : { numer: nr } });

export const zapiszPlikDlaStudentow = ({ zadanie }: Ukladane): void => pobierzPlik(zapiszZadanie(dlaStudenta(zadanie)), 'application/json', nazwaPliku(`${zadanie.tytul}, dla studentów`, 'json'));

export const zapiszPlikProwadzacego = ({ zadanie, rozdane }: Ukladane): void => pobierzPlik(zapiszZadanie(zadanie, rozdane), 'application/json', nazwaPliku(zadanie.tytul, 'json'));

export async function otworzPlikZadania(plik: File): Promise<void> {
  const w = zadanieZTekstu(await plik.text());
  if (w.ok) await otworzWczytane(w.zadanie, w.rozdane);
  else powiadom({ tytul: `Nie można otworzyć pliku „${plik.name}”`, opis: w.powod, czas: 10_000 });
}

/** Plik i link niosą to samo. Student dostaje swoją belkę, a wykładowca wraca do układania. */
export async function otworzWczytane(wczytane: Zadanie, rozdane: readonly Zadanie[] = []): Promise<void> {
  const { student, ...zadanie } = wczytane;
  if (student) await rozwiaz(zadanie, student.numer ?? null);
  else uklada({ klucz: crypto.randomUUID(), zadanie, od: 1, ile: 30, rozdane });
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
  void zapamietaj(klucz, () => odpowiedziWPamieci.zapisz(klucz, o), o);
};

const PRZED_KAZDA_INNA = 0;

/** To samo zadanie otwarte drugi raz pamięta numer i wpisane liczby. */
export async function rozwiaz(zadanie: Zadanie, nr: number | null): Promise<void> {
  const klucz = `${zadanie.ziarno}:${zadanie.tytul}`;
  const [student, zapisane] = await Promise.all([studentWPamieci.odczytaj(klucz), odpowiedziWPamieci.wszystkie(poczatekKluczy(klucz))]);
  zatwierdzPole();
  const { rozwiazywane } = useZadania.getState();
  const naEkranie = rozwiazywane?.klucz === klucz && !rozwiazywane.podglad ? rozwiazywane : null;
  const dawny = student.stan === 'jest' ? student.wartosc : null;
  const zDawnegoZapisu = Object.entries(dawny?.odpowiedzi ?? {}).flatMap(([wielkosc, wartosc]) => (dawny?.numer ? [{ zadanie: klucz, numer: dawny.numer, wielkosc, wartosc, belka: null, kiedy: PRZED_KAZDA_INNA }] : []));

  const otwarte: Rozwiazywane = {
    klucz, zadanie, numer: nr ?? naEkranie?.numer ?? dawny?.numer ?? null, podglad: false,
    odpowiedzi: najnowsze(zDawnegoZapisu, (zapisane ?? []).map((w) => w.wartosc), nieudaneOdpowiedzi(klucz), naEkranie?.odpowiedzi ?? []),
  };

  odczytano(student.stan !== 'nieczytelne' && zapisane !== null);
  useZadania.setState({ tryb: 'rozwiazuje', ukladane: null, rozwiazywane: otwarte, zInnegoOkna: null });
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
