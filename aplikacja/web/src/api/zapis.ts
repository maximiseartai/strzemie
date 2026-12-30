/** Otwieranie, zapis i kopia robocza projektu. Stan połączenia z serwerem ma tu jednego właściciela. */
import { create } from 'zustand';
import { projektStartowy, PRZYKLADY, zProjekt, type Projekt } from '@strzemie/silnik';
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
  zapisuje: boolean;
  /** Nowsza wersja z serwera, która czeka na decyzję użytkownika. */
  konflikt: ZapisanyProjekt | null;
}

export const useZapis = create<StanZapisu>(() => ({
  okno: null, lista: null, brakSerwera: false, zapisuje: false, konflikt: null,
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
  const odp = await pytaj(pobierzListe());
  if (odp.stan === 'ok') useZapis.setState({ lista: odp.dane });
}

export const jestZapisany = (s: { projekt: Projekt; zapisany: Projekt | null }): boolean => s.projekt === s.zapisany;

// ---------------------------------------------------------------- otwieranie

/**
 * Otwiera projekt. Niezapisane zmiany poprzedniego nie giną: można do niego wrócić razem z historią cofania.
 */
function zamien(projekt: Projekt, zrodlo: Zrodlo | null): void {
  const poprzedni = useProjekt.getState();
  otworzProjekt(projekt, zrodlo);
  useWidok.setState({ zaznaczenie: null, x: null, xPrzypiety: null });
  zamknijOkno();
  if (jestZapisany(poprzedni) || jestGotowy(poprzedni.projekt)) return;
  powiadom({
    tytul: `Otwarto „${projekt.nazwa}”`,
    opis: `W „${poprzedni.projekt.nazwa}” zostały niezapisane zmiany.`,
    czas: 20_000,
    przycisk: 'Wróć do tamtej',
    onPrzycisk: () => useProjekt.setState(poprzedni),
  });
}

/** Belka startowa albo przykład, w których użytkownik niczego nie zmienił. */
function jestGotowy(p: Projekt): boolean {
  const tresc = JSON.stringify(p);
  return [projektStartowy(), ...PRZYKLADY.map((e) => e.projekt)].some((g) => JSON.stringify(g) === tresc);
}

/** Otwiera kopię przykładu jako nowy projekt. Powrót jest zawsze, bo przykłady ogląda się jeden po drugim. */
export function otworzPrzyklad(projekt: Projekt): void {
  const poprzedni = useProjekt.getState();
  zamknijOkno();
  if (projekt === poprzedni.projekt) return;
  otworzProjekt(projekt, null);
  useWidok.setState({ zaznaczenie: null, x: null, xPrzypiety: null });
  const niezapisane = !jestZapisany(poprzedni) && !jestGotowy(poprzedni.projekt);
  powiadom({
    tytul: `Otwarto kopię: ${projekt.nazwa}`,
    opis: niezapisane ? `W „${poprzedni.projekt.nazwa}” zostały niezapisane zmiany.` : 'Możesz ją dowolnie zmieniać i zapisać.',
    czas: 20_000,
    przycisk: 'Wróć do tamtej',
    onPrzycisk: () => useProjekt.setState(poprzedni),
  });
}

export const nowaBelka = (): void => zamien(projektStartowy(), null);

export async function otworzZapisany(id: string): Promise<void> {
  const odp = await pytaj(pobierzProjekt(id));
  if (odp.stan === 'ok') zamien(odp.dane.projekt, { id: odp.dane.id, rewizja: odp.dane.rewizja });
  else if (odp.stan === 'brakProjektu') {
    powiadom({ tytul: 'Tego projektu już nie ma', opis: 'Usunięto go w innym oknie.' });
    void odswiezListe();
  } else if (odp.stan === 'odmowa') powiadom({ tytul: 'Nie udało się otworzyć projektu', opis: odp.tresc });
}

export async function otworzPlik(plik: File): Promise<void> {
  const wynik = projektZTekstu(await plik.text());
  if (wynik.ok) zamien(wynik.projekt, null);
  else powiadom({ tytul: `Nie można otworzyć pliku „${plik.name}”`, opis: wynik.powod, czas: 10_000 });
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

/** Zapisuje bieżący projekt na serwerze. Przy pierwszym zapisie tworzy nowy wpis. */
export async function zapisz(): Promise<void> {
  const s = useProjekt.getState();
  if (useZapis.getState().zapisuje || jestZapisany(s)) return;
  await wyslij(s.projekt, s.zrodlo);
}

/** Zapisuje kopię pod nową nazwą i na niej pracujemy dalej. */
export async function zapiszJako(nazwa: string): Promise<void> {
  if (useZapis.getState().zapisuje) return;
  const s = useProjekt.getState();
  const projekt = nazwa === s.projekt.nazwa ? s.projekt : { ...s.projekt, nazwa };
  if (await wyslij(projekt, null)) useProjekt.setState({ projekt });
}

async function wyslij(projekt: Projekt, zrodlo: Zrodlo | null): Promise<boolean> {
  useZapis.setState({ zapisuje: true });
  let odp = await pytaj(zrodlo ? zapiszProjekt(zrodlo.id, zrodlo.rewizja, projekt) : dodajProjekt(projekt));
  // Projekt usunięto w innym oknie, a tu nadal się na nim pracuje. Zapis tworzy go od nowa.
  if (odp.stan === 'brakProjektu') odp = await pytaj(dodajProjekt(projekt));
  useZapis.setState({ zapisuje: false });
  switch (odp.stan) {
    case 'ok':
      potwierdzZapis(projekt, { id: odp.dane.id, rewizja: odp.dane.rewizja });
      void odswiezListe();
      return true;
    case 'konflikt':
      useZapis.setState({ konflikt: odp.aktualny, okno: null });
      return false;
    case 'brakSerwera':
      powiadom({ tytul: 'Nie zapisano na serwerze', opis: 'Zmiany są bezpieczne w tej przeglądarce.', przycisk: 'Zapisz do pliku', onPrzycisk: zapiszDoPliku });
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
  if (wybor === 'moja') await wyslij(projekt, { id: konflikt.id, rewizja: konflikt.rewizja });
  else if (wybor === 'nowsza') zamien(konflikt.projekt, { id: konflikt.id, rewizja: konflikt.rewizja });
  else await zapiszJako(`${projekt.nazwa.slice(0, 110)} (kopia)`);
}

export async function usunZListy(wpis: WpisListy): Promise<void> {
  const odp = await pytaj(usunProjekt(wpis.id));
  if (odp.stan === 'odmowa') powiadom({ tytul: 'Nie usunięto projektu', opis: odp.tresc });
  if (odp.stan !== 'ok' && odp.stan !== 'brakProjektu') return;
  useZapis.setState((s) => ({ lista: s.lista?.filter((w) => w.id !== wpis.id) ?? null }));
  const { zrodlo, zapisany } = useProjekt.getState();
  const otwarty = zrodlo?.id === wpis.id;
  if (otwarty) useProjekt.setState({ zapisany: null });
  powiadom({
    tytul: `Usunięto „${wpis.nazwa}”`,
    czas: 8000,
    przycisk: 'Cofnij',
    onPrzycisk: async () => {
      const przywrocony = await pytaj(przywrocProjekt(wpis.id));
      if (przywrocony.stan === 'ok' && otwarty && useProjekt.getState().zrodlo?.id === wpis.id) useProjekt.setState({ zapisany });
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

/** Odtwarza pracę sprzed odświeżenia i pilnuje kopii roboczej. Wywoływane raz, przy starcie. */
export function uruchomKopieRobocza(): void {
  try {
    const kopia = JSON.parse(odczytajKopie() ?? 'null') as { projekt?: unknown; zrodlo?: Zrodlo | null; zapisany?: boolean } | null;
    const wynik = zProjekt.safeParse(kopia?.projekt);
    if (kopia && wynik.success) {
      otworzProjekt(wynik.data, kopia.zrodlo ?? null);
      if (!kopia.zapisany) useProjekt.setState({ zapisany: null });
    }
  } catch {
    // Uszkodzona kopia robocza to brak kopii. Startujemy od belki domyślnej.
  }

  let zegar: ReturnType<typeof setTimeout> | undefined;
  useProjekt.subscribe((s, przed) => {
    if (s.projekt === przed.projekt && s.zapisany === przed.zapisany && s.zrodlo === przed.zrodlo) return;
    clearTimeout(zegar);
    zegar = setTimeout(zapiszKopie, 400);
  });
  window.addEventListener('pagehide', zapiszKopie);
  // Serwer uruchomiony w międzyczasie zauważamy, gdy użytkownik wraca do okna.
  window.addEventListener('focus', () => {
    if (useZapis.getState().brakSerwera) void odswiezListe();
  });
}
