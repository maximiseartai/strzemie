/** Otwieranie i zapis projektu. Zapis dzieje się sam: po `npm start` w bazie na dysku, a w wersji ze strony w tej przeglądarce. */
import { create } from 'zustand';
import { projektStartowy, zProjekt, type Projekt } from '@strzemie/silnik';
import { otworzProjekt, potwierdzZapis, useProjekt, type Zrodlo } from '../stan/projekt.ts';
import { useWidok } from '../stan/widok.ts';
import {
  nazwaPliku, projektZTekstu, serwer, sprawdzProjekt, type Magazyn, type Odpowiedz, type PowodBraku, type WpisListy, type ZapisanyProjekt,
} from './klient.ts';
import { odbierzLink, skopiujLink } from './link.ts';
import { powiadom } from './powiadomienia.tsx';
import { przegladarka } from './przegladarka.ts';

/** Rozstrzyga to budowanie, a nie próba połączenia: wyłączony serwer nie może udawać pustej listy belek. */
export const W_PRZEGLADARCE = import.meta.env.MODE === 'strona';
const magazyn: Magazyn = W_PRZEGLADARCE ? przegladarka : serwer;

interface StanZapisu {
  /** Co pokazuje otwarte okno. null = zamknięte. */
  okno: 'projekty' | 'przyklady' | null;
  /** null = lista jeszcze nie przyszła. */
  lista: WpisListy[] | null;
  /** null = jest dokąd zapisywać. */
  brak: PowodBraku | null;
  /** Ostatnia wersja nie została przyjęta. */
  odrzucony: boolean;
  /** Nowsza wersja, która czeka na decyzję użytkownika. */
  konflikt: ZapisanyProjekt | null;
}

export const useZapis = create<StanZapisu>(() => ({
  okno: null, lista: null, brak: null, odrzucony: false, konflikt: null,
}));

export function otworzOkno(): void {
  useZapis.setState({ okno: 'projekty' });
  void odswiezListe();
}
export const otworzPrzyklady = (): void => useZapis.setState({ okno: 'przyklady' });
export const zamknijOkno = (): void => useZapis.setState({ okno: null });

/** Każda odpowiedź mówi też, czy jest dokąd zapisywać. Tylko o braku miejsca nie mówi odczyt, bo ten działa także w pełnej pamięci. */
async function pytaj<T>(odpowiedz: Promise<Odpowiedz<T>>): Promise<Odpowiedz<T>> {
  const wynik = await odpowiedz;
  useZapis.setState(({ brak }) => ({ brak: wynik.stan === 'brakZapisu' ? wynik.powod : brak === 'miejsce' ? brak : null }));
  return wynik;
}

export async function odswiezListe(): Promise<void> {
  const wraca = useZapis.getState().brak !== null;
  let odp = await pytaj(magazyn.lista());
  // Zmiany, których nie było dokąd zapisać, czekały na tę chwilę. Trafiają na listę od razu.
  if (wraca && odp.stan === 'ok') {
    await zapisz();
    odp = await pytaj(magazyn.lista());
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

/** Zanim otworzymy coś innego, bieżąca belka trafia na listę. Fałsz, gdy najpierw trzeba rozstrzygnąć konflikt wersji. */
async function zapiszPrzedZmiana(): Promise<boolean> {
  await zapisz();
  return useZapis.getState().konflikt === null;
}

/** Zapis dzieje się sam, więc bez tego na liście stanęłoby kilka belek o tej samej nazwie. */
async function zWolnaNazwa(projekt: Projekt): Promise<Projekt> {
  const odp = await pytaj(magazyn.lista());
  const zajete = new Set(odp.stan === 'ok' ? odp.dane.map((w) => w.nazwa) : []);
  let nazwa = projekt.nazwa;
  for (let nr = 2; zajete.has(nazwa); nr++) nazwa = `${projekt.nazwa} ${nr}`;
  return nazwa === projekt.nazwa ? projekt : { ...projekt, nazwa };
}

/** Otwiera kopię przykładu jako nowy projekt. Powrót jest zawsze, bo przykłady ogląda się jeden po drugim. */
export async function otworzPrzyklad(projekt: Projekt): Promise<void> {
  zamknijOkno();
  if (projekt === useProjekt.getState().projekt || !(await zapiszPrzedZmiana())) return;
  otworzKopie(await zWolnaNazwa(projekt), 'Otwarto kopię', true);
}

function otworzKopie(kopia: Projekt, slowa: string, zPowrotem: boolean): void {
  const poprzedni = useProjekt.getState();
  otworzProjekt(kopia, null);
  useWidok.setState(NOWA_BELKA_NA_EKRANIE);
  if (zPowrotem) powiadom({
    tytul: `${slowa}: ${kopia.nazwa}`,
    // Zapisana belka czeka w Projektach, więc powiadomienie nie musi długo zasłaniać tego, co jest pod nim.
    ...(jestZapisany(poprzedni) ? {} : { opis: `W „${poprzedni.projekt.nazwa}” zostały niezapisane zmiany.`, czas: 20_000 }),
    przycisk: 'Wróć do tamtej',
    onPrzycisk: () => useProjekt.setState(poprzedni),
  });
}

/** Belki z linków, dokładnie takie, jakie przyszły. Zmieniona to już inny obiekt. */
const zLinkow = new WeakSet<Projekt>();

/** Na ekranie jest belka z linku, a na liście jej jeszcze nie ma. */
export const czekaZLinku = (s: { projekt: Projekt; zrodlo: Zrodlo | null }): boolean => s.zrodlo === null && zLinkow.has(s.projekt);

/** Belka od kogoś innego niczego nie zastępuje: poprzednia zostaje na liście, a ta trafia na nią dopiero po zmianie albo na życzenie. */
async function otworzZLinku(dane: unknown): Promise<void> {
  const wynik = sprawdzProjekt(dane);
  if (!wynik.ok) return powiadom({ tytul: 'Nie można otworzyć belki z linku', opis: wynik.powod, czas: 10_000 });
  zamknijOkno();
  // Link nie czeka na wybór wersji. Gdy tamtą belkę zmieniono też w innym oknie, zostają obie.
  if (!(await zapiszPrzedZmiana())) await rozwiazKonflikt('obie');
  // Kto wszedł prosto z linku, nie ma do czego wracać: belki, od której zaczyna program, nawet nie widział.
  const s = useProjekt.getState();
  const cosBylo = s.sesja > 0 || s.zrodlo !== null || !jestZapisany(s);
  const kopia = await zWolnaNazwa(wynik.projekt);
  zLinkow.add(kopia);
  otworzKopie(kopia, 'Otwarto belkę z linku', cosBylo);
}

/** Co zrobić z rzeczą z linku. Nowy rodzaj linku to nowy wiersz. */
const Z_LINKU: Record<string, (dane: unknown) => void | Promise<void>> = {
  belka: otworzZLinku,
  zadanie: async (dane) => (await import('../zadania/otworz.ts')).otworzZadanie(dane),
};

async function otworzLink(): Promise<void> {
  const link = await odbierzLink();
  if (link === null) return;
  if (link !== 'uszkodzony' && Object.hasOwn(Z_LINKU, link.rodzaj)) await Z_LINKU[link.rodzaj]!(link.dane);
  else powiadom({ tytul: 'Nie można otworzyć linku', opis: 'Jest niepełny albo uszkodzony. Skopiuj go jeszcze raz w całości.', czas: 10_000 });
}

/** Otwiera link, z którym otwarto program, i każdy następny wklejony w tej samej karcie. */
export function sluchajLinkow(): () => void {
  const naZmiane = () => void otworzLink();
  naZmiane();
  window.addEventListener('hashchange', naZmiane);
  return () => window.removeEventListener('hashchange', naZmiane);
}

export const skopiujLinkDoBelki = (): Promise<void> => skopiujLink('belka', useProjekt.getState().projekt);

export async function nowaBelka(): Promise<void> {
  if (await zapiszPrzedZmiana()) zamien(await zWolnaNazwa(projektStartowy()), null);
}

export async function otworzZapisany(id: string): Promise<void> {
  if (!(await zapiszPrzedZmiana())) return;
  const odp = await pytaj(magazyn.odczytaj(id));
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

/** Zapisuje bieżący projekt, jeśli jest co zapisać. Belkę z linku, której nikt nie zmienił, tylko `naZyczenie`. */
export const zapisz = (naZyczenie = false): Promise<void> => wKolejce(async () => {
  const s = useProjekt.getState();
  if (useZapis.getState().konflikt || (jestZapisany(s) && !(naZyczenie && czekaZLinku(s)))) return;
  await wyslij(s.projekt, s.zrodlo);
});

/** Zapisuje kopię pod nową nazwą i na niej pracujemy dalej. */
export const zapiszJako = (nazwa: string): Promise<boolean> => wKolejce(async () => {
  const s = useProjekt.getState();
  const projekt = nazwa === s.projekt.nazwa ? s.projekt : { ...s.projekt, nazwa };
  const zapisany = await wyslij(projekt, null);
  if (zapisany && useProjekt.getState().sesja === s.sesja) useProjekt.setState({ projekt });
  // O kopię użytkownik prosi sam, więc brak zapisu nie może przejść bez słowa tak jak przy zapisie w tle.
  const { brak } = useZapis.getState();
  if (brak) powiadom({ tytul: 'Nie zapisano kopii', opis: `${BRAK[brak]} Możesz zapisać belkę do pliku.` });
  return zapisany;
});

/** Jedno zdanie o tym, dlaczego nie ma dokąd zapisać. */
export const BRAK: Record<PowodBraku, string> = {
  serwer: 'Serwer nie odpowiada.',
  pamiec: 'Ta przeglądarka nie pozwala zapisywać.',
  miejsce: 'W przeglądarce skończyło się miejsce.',
};

async function wyslij(projekt: Projekt, zrodlo: Zrodlo | null): Promise<boolean> {
  const { sesja } = useProjekt.getState();
  let odp = await pytaj(zrodlo ? magazyn.zapisz(zrodlo.id, zrodlo.rewizja, projekt) : magazyn.dodaj(projekt));
  // Projekt usunięto w innym oknie, a tu nadal się na nim pracuje. Zapis tworzy go od nowa.
  if (odp.stan === 'brakProjektu') odp = await pytaj(magazyn.dodaj(projekt));
  useZapis.setState({ odrzucony: odp.stan === 'odmowa', ...(odp.stan === 'ok' ? { brak: null } : {}) });
  switch (odp.stan) {
    case 'ok':
      if (useProjekt.getState().sesja === sesja) {
        potwierdzZapis(projekt, { id: odp.dane.id, rewizja: odp.dane.rewizja });
        // Od razu, bo karta otwarta za chwilę wzięłaby kopię, która nie wie o tym zapisie, i zapisałaby belkę drugi raz.
        zapiszKopie();
      }
      return true;
    case 'konflikt':
      useZapis.setState({ konflikt: odp.aktualny, okno: null });
      return false;
    case 'brakZapisu':
      // Mówi o tym nagłówek. Powiadomienie wracałoby po każdej zmianie.
      return false;
    case 'brakProjektu':
    case 'odmowa':
      powiadom({ tytul: 'Nie zapisano projektu', opis: odp.stan === 'odmowa' ? odp.tresc : 'Nie ma już takiego projektu.' });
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
  const odp = await wKolejce(() => pytaj(magazyn.usun(wpis.id)));
  if (odp.stan === 'odmowa') powiadom({ tytul: 'Nie usunięto projektu', opis: odp.tresc });
  if (odp.stan !== 'ok' && odp.stan !== 'brakProjektu') return;
  useZapis.setState((s) => ({ lista: s.lista?.filter((w) => w.id !== wpis.id) ?? null }));
  const otwarty = useProjekt.getState();
  const byl = otwarty.zrodlo?.id === wpis.id;
  if (byl) otworzProjekt(projektStartowy(), null);
  // Usunięta belka zrobiła miejsce tej, która na nie czekała.
  else if (useZapis.getState().brak === 'miejsce') void zapisz();
  powiadom({
    tytul: `Usunięto „${wpis.nazwa}”`,
    czas: 8000,
    przycisk: 'Cofnij',
    onPrzycisk: async () => {
      const przywrocony = await pytaj(magazyn.przywroc(wpis.id));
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
  const s = useProjekt.getState();
  const tresc = JSON.stringify({ projekt: s.projekt, zrodlo: s.zrodlo, zapisany: jestZapisany(s), zLinku: czekaZLinku(s) });
  try {
    sessionStorage.setItem(KLUCZ, tresc);
    localStorage.setItem(KLUCZ, tresc);
  } catch {
    // Pamięć przeglądarki bywa pełna albo wyłączona. Praca idzie dalej, a zapis na liście i do pliku działa bez niej.
  }
}

/** Przerwa w pracy, po której zmiany trafiają na listę, ms. */
const CISZA = 1200;

/** Odtwarza pracę sprzed odświeżenia i od tej chwili zapisuje każdą zmianę. Wywoływane raz, przy starcie. */
export function uruchomZapis(): void {
  try {
    const kopia = JSON.parse(odczytajKopie() ?? 'null') as { projekt?: unknown; zrodlo?: Zrodlo | null; zapisany?: boolean; zLinku?: boolean } | null;
    const wynik = zProjekt.safeParse(kopia?.projekt);
    if (kopia && wynik.success) {
      if (kopia.zLinku) zLinkow.add(wynik.data);
      otworzProjekt(wynik.data, kopia.zrodlo ?? null, !kopia.zapisany);
    }
  } catch {
    // Uszkodzona kopia robocza to brak kopii. Startujemy od belki domyślnej.
  }

  let zegarKopii: ReturnType<typeof setTimeout> | undefined;
  let zegarZapisu: ReturnType<typeof setTimeout> | undefined;
  const zaplanujZapis = () => {
    clearTimeout(zegarZapisu);
    zegarZapisu = setTimeout(() => void zapisz(), CISZA);
  };
  zaplanujZapis();
  useProjekt.subscribe((s, przed) => {
    if (s.projekt === przed.projekt && s.zapisany === przed.zapisany && s.zrodlo === przed.zrodlo) return;
    clearTimeout(zegarKopii);
    zegarKopii = setTimeout(zapiszKopie, 400);
    zaplanujZapis();
  });
  window.addEventListener('pagehide', zapiszKopie);
  // Serwer uruchomiony w międzyczasie zauważamy, gdy użytkownik wraca do okna.
  window.addEventListener('focus', () => {
    if (useZapis.getState().brak) void odswiezListe();
  });
}
