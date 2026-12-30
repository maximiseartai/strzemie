/** Otwieranie i zapis projektu. Zapis dzieje się sam, na serwerze i w przeglądarce. Stan połączenia z serwerem ma tu jednego właściciela. */
import { create } from 'zustand';
import { projektStartowy, zProjekt, type Projekt } from '@strzemie/silnik';
import { otworzProjekt, potwierdzZapis, useProjekt, type Zrodlo } from '../stan/projekt.ts';
import { useWidok } from '../stan/widok.ts';
import {
  dodajProjekt, nazwaPliku, pobierzListe, pobierzProjekt, projektZTekstu, przywrocProjekt, usunProjekt, zapiszProjekt,
  type Odpowiedz, type WpisListy, type ZapisanyProjekt,
} from './klient.ts';
import { powiadom } from './powiadomienia.tsx';

interface StanZapisu {
  /** Co pokazuje otwarte okno. null = zamknięte. */
  okno: 'projekty' | 'przyklady' | null;
  /** null = lista jeszcze nie przyszła. */
  lista: WpisListy[] | null;
  brakSerwera: boolean;
  /** Serwer odpowiada, ale nie przyjął ostatniej wersji. */
  odrzucony: boolean;
  /** Nowsza wersja z serwera, która czeka na decyzję użytkownika. */
  konflikt: ZapisanyProjekt | null;
}

export const useZapis = create<StanZapisu>(() => ({
  okno: null, lista: null, brakSerwera: false, odrzucony: false, konflikt: null,
}));

export function otworzOkno(): void {
  useZapis.setState({ okno: 'projekty' });
  void odswiezListe();
}
export const otworzPrzyklady = (): void => useZapis.setState({ okno: 'przyklady' });
export const zamknijOkno = (): void => useZapis.setState({ okno: null });

/** Każda odpowiedź mówi też, czy serwer działa. */
async function pytaj<T>(odpowiedz: Promise<Odpowiedz<T>>): Promise<Odpowiedz<T>> {
  const wynik = await odpowiedz;
  useZapis.setState({ brakSerwera: wynik.stan === 'brakSerwera' });
  return wynik;
}

export async function odswiezListe(): Promise<void> {
  const wraca = useZapis.getState().brakSerwera;
  let odp = await pytaj(pobierzListe());
  // Zmiany zrobione bez serwera czekały na jego powrót. Trafiają na niego od razu i są już na liście.
  if (wraca && odp.stan === 'ok') {
    await zapisz();
    odp = await pytaj(pobierzListe());
  }
  if (odp.stan === 'ok') useZapis.setState({ lista: odp.dane });
}

export const jestZapisany = (s: { projekt: Projekt; zapisany: Projekt | null }): boolean => s.projekt === s.zapisany;

// ---------------------------------------------------------------- otwieranie

/** Otwarta belka od razu jest na ekranie, także gdy ktoś otworzył ją ze strony z menu. */
const NOWA_BELKA_NA_EKRANIE = { strona: 'belka', zaznaczenie: null, x: null, xPrzypiety: null } as const;

/**
 * Otwiera projekt. Niezapisane zmiany poprzedniego nie giną: można do niego wrócić razem z historią cofania.
 */
function zamien(projekt: Projekt, zrodlo: Zrodlo | null, doZapisania = false): void {
  const poprzedni = useProjekt.getState();
  otworzProjekt(projekt, zrodlo, doZapisania);
  useWidok.setState(NOWA_BELKA_NA_EKRANIE);
  zamknijOkno();
  if (jestZapisany(poprzedni)) return;
  powiadom({
    tytul: `Otwarto „${projekt.nazwa}”`,
    opis: `W „${poprzedni.projekt.nazwa}” zostały niezapisane zmiany.`,
    czas: 20_000,
    przycisk: 'Wróć do tamtej',
    onPrzycisk: () => useProjekt.setState(poprzedni),
  });
}

/** Zanim otworzymy coś innego, bieżąca belka trafia na serwer. Fałsz, gdy najpierw trzeba rozstrzygnąć konflikt wersji. */
async function zapiszPrzedZmiana(): Promise<boolean> {
  await zapisz();
  return useZapis.getState().konflikt === null;
}

/** Zapis dzieje się sam, więc bez tego na liście stanęłoby kilka belek o tej samej nazwie. */
async function zWolnaNazwa(projekt: Projekt): Promise<Projekt> {
  const odp = await pytaj(pobierzListe());
  const zajete = new Set(odp.stan === 'ok' ? odp.dane.map((w) => w.nazwa) : []);
  let nazwa = projekt.nazwa;
  for (let nr = 2; zajete.has(nazwa); nr++) nazwa = `${projekt.nazwa} ${nr}`;
  return nazwa === projekt.nazwa ? projekt : { ...projekt, nazwa };
}

/** Otwiera kopię przykładu jako nowy projekt. Powrót jest zawsze, bo przykłady ogląda się jeden po drugim. */
export async function otworzPrzyklad(projekt: Projekt): Promise<void> {
  zamknijOkno();
  if (projekt === useProjekt.getState().projekt || !(await zapiszPrzedZmiana())) return;
  const kopia = await zWolnaNazwa(projekt);
  const poprzedni = useProjekt.getState();
  otworzProjekt(kopia, null);
  useWidok.setState(NOWA_BELKA_NA_EKRANIE);
  powiadom({
    tytul: `Otwarto kopię: ${kopia.nazwa}`,
    // Zapisana belka czeka w Projektach, więc powiadomienie nie musi długo zasłaniać tego, co jest pod nim.
    ...(jestZapisany(poprzedni) ? {} : { opis: `W „${poprzedni.projekt.nazwa}” zostały niezapisane zmiany.`, czas: 20_000 }),
    przycisk: 'Wróć do tamtej',
    onPrzycisk: () => useProjekt.setState(poprzedni),
  });
}

export async function nowaBelka(): Promise<void> {
  if (await zapiszPrzedZmiana()) zamien(await zWolnaNazwa(projektStartowy()), null);
}

export async function otworzZapisany(id: string): Promise<void> {
  if (!(await zapiszPrzedZmiana())) return;
  const odp = await pytaj(pobierzProjekt(id));
  if (odp.stan === 'ok') zamien(odp.dane.projekt, { id: odp.dane.id, rewizja: odp.dane.rewizja });
  else if (odp.stan === 'brakProjektu') {
    powiadom({ tytul: 'Tego projektu już nie ma', opis: 'Usunięto go w innym oknie.' });
    void odswiezListe();
  } else if (odp.stan === 'odmowa') powiadom({ tytul: 'Nie udało się otworzyć projektu', opis: odp.tresc });
}

export async function otworzPlik(plik: File): Promise<void> {
  const wynik = projektZTekstu(await plik.text());
  if (wynik.ok) {
    if (await zapiszPrzedZmiana()) zamien(wynik.projekt, null, true);
  } else powiadom({ tytul: `Nie można otworzyć pliku „${plik.name}”`, opis: wynik.powod, czas: 10_000 });
}

export function zapiszDoPliku(): void {
  const { projekt } = useProjekt.getState();
  pobierzPlik(JSON.stringify(projekt, null, 2), 'application/json', nazwaPliku(projekt.nazwa, 'json'));
}

export function pobierzPlik(tresc: string, typ: string, nazwa: string): void {
  const url = URL.createObjectURL(new Blob([tresc], { type: typ }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nazwa;
  a.click();
  // Safari zaczyna pobieranie dopiero po powrocie z obsługi kliknięcia.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---------------------------------------------------------------- zapis

/** Zapisy idą po kolei, bo każdy potrzebuje numeru rewizji z poprzedniego. */
let kolejka: Promise<unknown> = Promise.resolve();

function wKolejce<T>(zadanie: () => Promise<T>): Promise<T> {
  const wynik = kolejka.then(zadanie);
  kolejka = wynik.catch(() => undefined);
  return wynik;
}

/** Zapisuje bieżący projekt na serwerze, jeśli jest co zapisać. */
export const zapisz = (): Promise<void> => wKolejce(async () => {
  const s = useProjekt.getState();
  if (jestZapisany(s) || useZapis.getState().konflikt) return;
  await wyslij(s.projekt, s.zrodlo);
});

/** Zapisuje kopię pod nową nazwą i na niej pracujemy dalej. */
export const zapiszJako = (nazwa: string): Promise<boolean> => wKolejce(async () => {
  const s = useProjekt.getState();
  const projekt = nazwa === s.projekt.nazwa ? s.projekt : { ...s.projekt, nazwa };
  const zapisany = await wyslij(projekt, null);
  if (zapisany && useProjekt.getState().sesja === s.sesja) useProjekt.setState({ projekt });
  // O kopię użytkownik prosi sam, więc brak serwera nie może przejść bez słowa tak jak przy zapisie w tle.
  if (useZapis.getState().brakSerwera) powiadom({ tytul: 'Nie zapisano kopii', opis: 'Serwer nie odpowiada. Możesz zapisać belkę do pliku.' });
  return zapisany;
});

async function wyslij(projekt: Projekt, zrodlo: Zrodlo | null): Promise<boolean> {
  const { sesja } = useProjekt.getState();
  let odp = await pytaj(zrodlo ? zapiszProjekt(zrodlo.id, zrodlo.rewizja, projekt) : dodajProjekt(projekt));
  // Projekt usunięto w innym oknie, a tu nadal się na nim pracuje. Zapis tworzy go od nowa.
  if (odp.stan === 'brakProjektu') odp = await pytaj(dodajProjekt(projekt));
  useZapis.setState({ odrzucony: odp.stan === 'odmowa' });
  switch (odp.stan) {
    case 'ok':
      if (useProjekt.getState().sesja === sesja) potwierdzZapis(projekt, { id: odp.dane.id, rewizja: odp.dane.rewizja });
      return true;
    case 'konflikt':
      useZapis.setState({ konflikt: odp.aktualny, okno: null });
      return false;
    case 'brakSerwera':
      // Mówi o tym nagłówek. Powiadomienie wracałoby po każdej zmianie.
      return false;
    case 'brakProjektu':
    case 'odmowa':
      powiadom({ tytul: 'Nie zapisano projektu', opis: odp.stan === 'odmowa' ? odp.tresc : 'Serwer nie znalazł projektu.' });
      return false;
    default:
      return odp satisfies never;
  }
}

/** Rozstrzygnięcie konfliktu: moja wersja zastępuje nowszą, nowsza zastępuje moją albo zostają obie. */
export async function rozwiazKonflikt(wybor: 'moja' | 'nowsza' | 'obie'): Promise<void> {
  const { konflikt } = useZapis.getState();
  if (!konflikt) return;
  const { projekt } = useProjekt.getState();
  useZapis.setState({ konflikt: null });
  if (wybor === 'moja') await wKolejce(() => wyslij(projekt, { id: konflikt.id, rewizja: konflikt.rewizja }));
  else if (wybor === 'nowsza') zamien(konflikt.projekt, { id: konflikt.id, rewizja: konflikt.rewizja });
  else await zapiszJako(`${projekt.nazwa.slice(0, 110)} (kopia)`);
}

/** Usunięta otwarta belka znika też z ekranu, inaczej następny zapis utworzyłby ją od nowa. */
export async function usunZListy(wpis: WpisListy): Promise<void> {
  const odp = await wKolejce(() => pytaj(usunProjekt(wpis.id)));
  if (odp.stan === 'odmowa') powiadom({ tytul: 'Nie usunięto projektu', opis: odp.tresc });
  if (odp.stan !== 'ok' && odp.stan !== 'brakProjektu') return;
  useZapis.setState((s) => ({ lista: s.lista?.filter((w) => w.id !== wpis.id) ?? null }));
  const otwarty = useProjekt.getState();
  const byl = otwarty.zrodlo?.id === wpis.id;
  if (byl) otworzProjekt(projektStartowy(), null);
  powiadom({
    tytul: `Usunięto „${wpis.nazwa}”`,
    czas: 8000,
    przycisk: 'Cofnij',
    onPrzycisk: async () => {
      const przywrocony = await pytaj(przywrocProjekt(wpis.id));
      if (przywrocony.stan === 'ok' && byl) useProjekt.setState(otwarty);
      void odswiezListe();
    },
  });
}

// ---------------------------------------------------------------- kopia robocza

const KLUCZ = 'strzemie.roboczy';

/** Karta pamięta własną kopię, żeby odświeżenie nie pokazało pracy z drugiego okna. Po zamknięciu karty zostaje kopia wspólna. */
function odczytajKopie(): string | null {
  try {
    return sessionStorage.getItem(KLUCZ) ?? localStorage.getItem(KLUCZ);
  } catch {
    return null;
  }
}

function zapiszKopie(): void {
  const { projekt, zapisany, zrodlo } = useProjekt.getState();
  const tresc = JSON.stringify({ projekt, zrodlo, zapisany: projekt === zapisany });
  try {
    sessionStorage.setItem(KLUCZ, tresc);
    localStorage.setItem(KLUCZ, tresc);
  } catch {
    // Pamięć przeglądarki bywa pełna albo wyłączona. Praca idzie dalej, a zapis na serwerze i do pliku działa bez niej.
  }
}

/** Przerwa w pracy, po której zmiany idą na serwer, ms. */
const CISZA = 1200;

/** Odtwarza pracę sprzed odświeżenia i od tej chwili zapisuje każdą zmianę. Wywoływane raz, przy starcie. */
export function uruchomZapis(): void {
  try {
    const kopia = JSON.parse(odczytajKopie() ?? 'null') as { projekt?: unknown; zrodlo?: Zrodlo | null; zapisany?: boolean } | null;
    const wynik = zProjekt.safeParse(kopia?.projekt);
    if (kopia && wynik.success) {
      otworzProjekt(wynik.data, kopia.zrodlo ?? null, !kopia.zapisany);
    }
  } catch {
    // Uszkodzona kopia robocza to brak kopii. Startujemy od belki domyślnej.
  }

  let zegarKopii: ReturnType<typeof setTimeout> | undefined;
  let zegarSerwera: ReturnType<typeof setTimeout> | undefined;
  const zaplanujSerwer = () => {
    clearTimeout(zegarSerwera);
    zegarSerwera = setTimeout(() => void zapisz(), CISZA);
  };
  zaplanujSerwer();
  useProjekt.subscribe((s, przed) => {
    if (s.projekt === przed.projekt && s.zapisany === przed.zapisany && s.zrodlo === przed.zrodlo) return;
    clearTimeout(zegarKopii);
    zegarKopii = setTimeout(zapiszKopie, 400);
    zaplanujSerwer();
  });
  window.addEventListener('pagehide', zapiszKopie);
  // Serwer uruchomiony w międzyczasie zauważamy, gdy użytkownik wraca do okna.
  window.addEventListener('focus', () => {
    if (useZapis.getState().brakSerwera) void odswiezListe();
  });
}
