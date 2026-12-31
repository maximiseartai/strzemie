/** Otwieranie i zapis projektu. Zapis dzieje się sam: po `npm start` w bazie na dysku, a w wersji ze strony w tej przeglądarce. */
import { create } from 'zustand';
import { projektStartowy, type Projekt } from '@strzemie/silnik';
import { ocenZapis, type Pochodzenie } from '@strzemie/dokumenty';
import { odczytaj, odczytajJson } from '@strzemie/silnik/granica';
import { z } from 'zod';
import type { Powierzchnia } from '@strzemie/powierzchnie';
import type { Teczka } from '@strzemie/strop';
import type { Uklad } from '@strzemie/uklady';
import {
  dokument, jestBelka, jestPowierzchnia, jestTeczka, jestUkladem, jeszczeNicNieZapisano, migawka, naZmianeDokumentu, otworzTresc, potwierdz, type Dokument, type Tresc,
} from '../stan/dokument.ts';
import { zatwierdzPole } from '../stan/niezatwierdzone.ts';
import { krokiPowierzchni } from '../stan/powierzchnia.ts';
import { krokiSamejBelki, zZrodlo, type Zrodlo } from '../stan/projekt.ts';
import { zJson, type Json } from '@strzemie/edycja/json';
import { nicNieNarysowano } from '@strzemie/edycja/pusty-rysunek';
import { slowa } from '@strzemie/edycja/slowa';
import { krokiTeczki } from '../stan/teczka.ts';
import { krokiUkladu } from '../stan/uklad.ts';
import { useWidok } from '../stan/widok.ts';
import {
  nazwaPliku, serwer, sprawdzTresc, trescZTekstu, type Magazyn, type Odpowiedz, type PowodBraku, type WpisListy, type ZapisanyProjekt,
} from './klient.ts';
import { odbierzLink, skopiujLink } from './link.ts';
import { cosCzekaNaZapis, odlozDoPowrotuKarty, odlozPrzyZmianieBelki, pilnujOdlozonych, zabierzSwoje, zapiszOdlozone, zPraca, type Odlozone } from './odlozone.ts';
import { powiadom } from './powiadomienia.tsx';
import { nowyNumerPoKazdejZmianie, poZapisie, pracaNadKopia, rozpoznajTenDokument, toSamoIdWKazdejKarciePoUsunieciu, wrocDoPracy, zacznijOdTegoCoNaLiscie, zastepuje, type Praca } from './praca.ts';
import { przegladarka } from './przegladarka.ts';
import { wymagane } from '@strzemie/silnik/krotki';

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

export const jestZapisany = ({ tresc, zapisana }: Pick<Dokument, 'tresc' | 'zapisana'>): boolean => tresc === zapisana || nicNieNarysowano(tresc);

// ---------------------------------------------------------------- otwieranie

/** Otwarta belka od razu jest na ekranie, także gdy ktoś otworzył ją ze strony z menu. Pozostałe dokumenty zaczynają od rysunku, bo nie wszystkie widoki belki ich dotyczą. */
function naEkranie(t: Tresc) {
  const rysunek = !jestBelka(t) || ['rzut', 'klimat'].includes(useWidok.getState().widok);
  return { strona: 'belka', zaznaczenie: null, x: null, xPrzypiety: null, ...(rysunek ? { widok: '3d', panel: null, otwarte: null } as const : {}) } as const;
}

/** Powrót do tego, co jest teraz otwarte, w tym widoku, w którym to zostaje. Nowy dokument może mieć inne zakładki. */
function powrot(): () => void {
  const [{ tresc }, wroc, { widok }] = [dokument(), migawka(), useWidok.getState()];
  return () => {
    wroc();
    useWidok.setState({ ...naEkranie(tresc), widok });
  };
}

const doOdlozenia = (s: Dokument): Odlozone => ({ projekt: s.tresc, zrodlo: s.zrodlo, praca: nowyNumerPoKazdejZmianie() });

function odlozNiezapisana(): void {
  const s = dokument();

  if (!jestZapisany(s)) odlozPrzyZmianieBelki(doOdlozenia(s));
}

/**
 * Otwiera projekt. Niezapisane zmiany poprzedniego nie giną: można do niego wrócić razem z historią cofania.
 */
function zamien(tresc: Tresc, zrodlo: Zrodlo | null, doZapisania = false): void {
  const [poprzedni, wroc] = [dokument(), powrot()];
  otworzTresc(tresc, zrodlo, doZapisania);
  useWidok.setState(naEkranie(tresc));
  zamknijOkno();
  przypomnijONiezapisanej(poprzedni, wroc, `Otwarto „${tresc.nazwa}”`);
}

function przypomnijONiezapisanej(poprzedni: Dokument, wroc: () => void, tytul: string): void {
  if (jestZapisany(poprzedni)) return;

  powiadom({
    tytul,
    opis: `W „${poprzedni.tresc.nazwa}” zostały niezapisane zmiany.`,
    czas: 20_000,
    przycisk: 'Wróć do tamtej',
    onPrzycisk: () => void wrocPoZapisie(wroc),
  });
}

type Zamiana = 'zamieniono' | 'nie ma czego otworzyć' | 'czeka konflikt' | 'nie zapisano poprzedniego' | 'zmienił człowiek';

interface CzyjaZamiana {
  wolno(): boolean;
  wszystkoNaListe: boolean;
}

const CZLOWIEKA: CzyjaZamiana = { wolno: () => true, wszystkoNaListe: false };

async function zamienPoZapisie<T>(przygotuj: () => Promise<T | null>, podstaw: (nowe: T) => void, { wolno, wszystkoNaListe }: CzyjaZamiana = CZLOWIEKA): Promise<Zamiana> {
  for (;;) {
    zatwierdzPole();
    const { tresc } = dokument();
    await zapisz(wszystkoNaListe);

    if (useZapis.getState().konflikt) return 'czeka konflikt';
    const nowe = await przygotuj();
    zatwierdzPole();

    if (!wolno()) return 'zmienił człowiek';

    if (dokument().tresc !== tresc) continue;

    if (nowe === null) return 'nie ma czego otworzyć';

    if (wszystkoNaListe && !naLiscie(dokument())) return 'nie zapisano poprzedniego';
    odlozNiezapisana();
    podstaw(nowe);

    return 'zamieniono';
  }
}

function odpowiedzNaPytanieOWersje(): Promise<void> {
  return new Promise((gotowe) => {
    const przestan = useZapis.subscribe(({ konflikt }) => {
      if (konflikt) return;
      przestan();
      gotowe();
    });
  });
}

export async function wrocPoZapisie(wroc: () => void): Promise<void> {
  const nadalOpuszczany = rozpoznajTenDokument();

  const podstaw = (): void => {
    const [poprzedni, doTamtej] = [dokument(), powrot()];
    wroc();
    przypomnijONiezapisanej(poprzedni, doTamtej, `Na ekranie jest znowu „${dokument().tresc.nazwa}”`);
  };

  while ((await zamienPoZapisie(async () => podstaw, (f) => f(), { wolno: nadalOpuszczany, wszystkoNaListe: false })) === 'czeka konflikt') await odpowiedzNaPytanieOWersje();
}

/** Zapis dzieje się sam, więc bez tego na liście stanęłoby kilka belek o tej samej nazwie. */
async function zWolnaNazwa<T extends Tresc>(projekt: T, wlasneId?: string): Promise<T> {
  const odp = await pytaj(magazyn.lista());
  const zajete = new Set(odp.stan === 'ok' ? odp.dane.flatMap((w) => (w.id === wlasneId ? [] : [w.nazwa])) : []);
  let nazwa = projekt.nazwa;
  for (let nr = 2; zajete.has(nazwa); nr++) nazwa = `${projekt.nazwa} ${nr}`;
  return nazwa === projekt.nazwa ? projekt : { ...projekt, nazwa };
}

/** Otwiera kopię przykładu jako nowy projekt. Powrót jest zawsze, bo przykłady ogląda się jeden po drugim. */
export async function otworzPrzyklad(projekt: Projekt): Promise<void> {
  zamknijOkno();
  if (projekt === dokument().tresc) return;
  await zamienPoZapisie(() => zWolnaNazwa(projekt), (kopia) => otworzKopie(kopia, 'Otwarto kopię', true));
}

export const otworzOdAgenta = (tresc: Tresc, wolno: () => boolean): Promise<Zamiana> => {
  zamknijOkno();

  return zamienPoZapisie(() => zWolnaNazwa(tresc), (kopia) => otworzKopieAgenta(kopia), { wolno, wszystkoNaListe: true });
};

const otworzKopieAgenta = (kopia: Tresc, zrodlo: Zrodlo | null = null): void => otworzKopie(kopia, 'Agent otworzył', true, zrodlo === null, zrodlo);

const naEkraniePraca = (id: string): boolean => dokument().zrodlo?.id === id || nowyNumerPoKazdejZmianie().id === id;

const pochodzenieNaLiscie = ({ odmiana, przodkowie = [] }: ZapisanyProjekt): Pochodzenie | null => (odmiana === undefined ? null : { odmiana, przodkowie });

const rodzaj = (t: Tresc): string => ('rodzaj' in t ? t.rodzaj : 'belka');

function pokazZListy(zapisany: ZapisanyProjekt): void {
  if (naEkraniePraca(zapisany.id)) return;
  otworzKopieAgenta(zapisany.projekt, { id: zapisany.id, rewizja: zapisany.rewizja });
  zacznijOdTegoCoNaLiscie(zapisany);
}

async function miejsceDlaPracy(praca: Praca, tresc: Tresc, popraw: (nowa: Tresc) => void): Promise<(() => void) | null> {
  const odp = await pytaj(magazyn.odczytaj(praca.id));

  if (odp.stan === 'brakProjektu') {
    const kopia = await zWolnaNazwa(tresc);

    return () => {
      otworzKopieAgenta(kopia);
      wrocDoPracy(praca);
    };
  }

  if (odp.stan !== 'ok') return null;
  const naLiscie = odp.dane;
  const ocena = ocenZapis({ rewizja: naLiscie.rewizja, pochodzenie: pochodzenieNaLiscie(naLiscie) }, { rewizja: null, pochodzenie: praca });

  if (ocena === 'jestJuzZapisana' || ocena === 'jestWNowszej') return () => pokazZListy(naLiscie);

  if (ocena === 'zapisz' && rodzaj(naLiscie.projekt) === rodzaj(tresc)) {
    const nowa = await zWolnaNazwa(tresc, praca.id);

    return () => {
      pokazZListy(naLiscie);
      popraw(nowa);
      wrocDoPracy(praca);
    };
  }

  return praca.id === praca.odmiana ? null : miejsceDlaPracy({ ...praca, id: praca.odmiana }, tresc, popraw);
}

export function otworzPraceAgenta(praca: Praca, tresc: Tresc, { wolno, popraw }: { wolno(): boolean; popraw(nowa: Tresc): void }): Promise<Zamiana> {
  zamknijOkno();

  return zamienPoZapisie(() => miejsceDlaPracy(praca, tresc, popraw), (otworz) => otworz(), { wolno, wszystkoNaListe: true });
}

function otworzKopie(kopia: Tresc, slowa: string, zPowrotem: boolean, doZapisania = false, zrodlo: Zrodlo | null = null): void {
  const [poprzedni, wroc] = [dokument(), powrot()];
  otworzTresc(kopia, zrodlo, doZapisania);
  useWidok.setState(naEkranie(kopia));
  if (zPowrotem) powiadom({
    tytul: `${slowa}: ${kopia.nazwa}`,
    // Zapisana belka czeka w Projektach, więc powiadomienie nie musi długo zasłaniać tego, co jest pod nim.
    ...(jestZapisany(poprzedni) ? {} : { opis: `W „${poprzedni.tresc.nazwa}” zostały niezapisane zmiany.`, czas: 20_000 }),
    przycisk: 'Wróć do tamtej',
    onPrzycisk: () => void wrocPoZapisie(wroc),
  });
}

function powiedzCoPoprawiono(zmiany: readonly string[]): void {
  if (zmiany.length === 0) return;
  powiadom({ tytul: 'Program poprawił ten projekt przy otwieraniu', opis: `${zmiany.join(' ')} Siły są takie same jak przedtem.`, czas: 30_000 });
}

/** Belki z linków, dokładnie takie, jakie przyszły. Zmieniona to już inny obiekt. */
const zLinkow = new WeakSet<Tresc>();

/** Na ekranie jest belka z linku, a na liście jej jeszcze nie ma. */
export const czekaZLinku = ({ tresc, zrodlo }: Pick<Dokument, 'tresc' | 'zrodlo'>): boolean => zrodlo === null && zLinkow.has(tresc);

const naLiscie = (d: Dokument): boolean => jestZapisany(d) && !czekaZLinku(d);

export const wszystkoNaLiscie = (): boolean => naLiscie(dokument()) && !cosCzekaNaZapis();

/** Belka od kogoś innego niczego nie zastępuje: poprzednia zostaje na liście, a ta trafia na nią dopiero po zmianie albo na życzenie. */
async function otworzZLinku(dane: Json): Promise<void> {
  const wynik = sprawdzTresc(dane);
  if (!wynik.ok) return void powiadom({ tytul: 'Nie można otworzyć belki z linku', opis: wynik.powod, czas: 10_000 });
  zamknijOkno();
  const otworz = () => zamienPoZapisie(() => zWolnaNazwa(wynik.tresc), (kopia) => {
    // Kto wszedł prosto z linku, nie ma do czego wracać: belki, od której zaczyna program, nawet nie widział.
    const s = dokument();
    const cosBylo = s.sesja > 0 || s.zrodlo !== null || !jestZapisany(s);
    zLinkow.add(kopia);
    otworzKopie(kopia, `Otwarto ${slowa(kopia).biernik} z linku`, cosBylo);
    powiedzCoPoprawiono(wynik.zmiany);
  });

  // Link nie czeka na wybór wersji. Gdy tamtą belkę zmieniono też w innym oknie, zostają obie.
  while ((await otworz()) === 'czeka konflikt') await rozwiazKonflikt('obie');
}

/** Co zrobić z rzeczą z linku. Nowy rodzaj linku to nowy wiersz. */
const Z_LINKU: Record<string, (dane: Json) => void | Promise<void>> = {
  belka: otworzZLinku,
  konstrukcja: otworzZLinku,
  strop: otworzZLinku,
  powierzchnia: otworzZLinku,
  zadanie: async (dane) => (await import('../zadania/otworz.ts')).otworzZadanie(dane),
};

async function otworzLink(): Promise<void> {
  const link = await odbierzLink();
  if (link === null) return;
  if (link !== 'uszkodzony' && Object.hasOwn(Z_LINKU, link.rodzaj)) await wymagane(Z_LINKU[link.rodzaj], 'dane z linku')(link.dane);
  else powiadom({ tytul: 'Nie można otworzyć linku', opis: 'Jest niepełny albo uszkodzony. Skopiuj go jeszcze raz w całości.', czas: 10_000 });
}

/** Otwiera link, z którym otwarto program, i każdy następny wklejony w tej samej karcie. */
export function sluchajLinkow(): () => void {
  const naZmiane = () => void otworzLink();
  naZmiane();
  window.addEventListener('hashchange', naZmiane);
  return () => window.removeEventListener('hashchange', naZmiane);
}

export function skopiujLinkDoBelki(): Promise<void> {
  const { tresc } = dokument();
  return skopiujLink(slowa(tresc).link, tresc);
}

export async function nowaBelka(): Promise<void> {
  await zamienPoZapisie(() => zWolnaNazwa(projektStartowy()), (belka) => zamien(belka, null));
}

/** Nowa konstrukcja z prętów, także pusta kartka. */
export async function nowaKonstrukcja(uklad: Uklad): Promise<void> {
  await nowaKonstrukcjaZPowrotem(uklad);
}

export async function nowaKonstrukcjaZPowrotem(uklad: Uklad): Promise<(() => void) | null> {
  let wroc: (() => void) | null = null;

  await zamienPoZapisie(() => zWolnaNazwa(uklad), (nowa) => {
    wroc = powrot();
    zamien(nowa, null);
  });

  return wroc;
}

/** Nowa ściana albo płyta, także pusta kartka. */
export async function nowaPowierzchnia(powierzchnia: Powierzchnia): Promise<void> {
  await zamienPoZapisie(() => zWolnaNazwa(powierzchnia), (nowa) => zamien(nowa, null));
}

/** Nowy strop. Zaczyna się od rzutu, na którym ustawia się linie. */
export async function nowyStrop(teczka: Teczka): Promise<void> {
  await zamienPoZapisie(() => zWolnaNazwa(teczka), (nowa) => {
    zamien(nowa, null);
    useWidok.setState({ widok: 'rzut' });
  });
}

async function odczytajZapisany(id: string): Promise<ZapisanyProjekt | null> {
  const odp = await pytaj(magazyn.odczytaj(id));

  if (odp.stan === 'ok') return odp.dane;

  if (odp.stan === 'brakProjektu') {
    powiadom({ tytul: 'Tego projektu już nie ma', opis: 'Usunięto go w innym oknie.' });
    void odswiezListe();
  } else if (odp.stan === 'odmowa') powiadom({ tytul: 'Nie udało się otworzyć projektu', opis: odp.tresc });

  return null;
}

function otworzZapisanaWersje(zapisany: ZapisanyProjekt): void {
  zamien(zapisany.projekt, { id: zapisany.id, rewizja: zapisany.rewizja });
  powiedzCoPoprawiono(zapisany.zmiany);
  zacznijOdTegoCoNaLiscie(zapisany);
}

const otworzZListy = (id: string, czyja?: CzyjaZamiana): Promise<Zamiana> => zamienPoZapisie(() => odczytajZapisany(id), otworzZapisanaWersje, czyja);

export async function otworzZapisany(id: string): Promise<void> {
  await otworzZListy(id);
}

export const otworzZapisanyOdAgenta = (id: string, wolno: () => boolean): Promise<Zamiana> => otworzZListy(id, { wolno, wszystkoNaListe: true });

export async function otworzPlik(plik: File): Promise<void> {
  const wynik = trescZTekstu(await plik.text());
  if (wynik.ok) await zamienPoZapisie(async () => wynik.tresc, (tresc) => {
    zamien(tresc, null, true);
    powiedzCoPoprawiono(wynik.zmiany);
  });
  else powiadom({ tytul: `Nie można otworzyć pliku „${plik.name}”`, opis: wynik.powod, czas: 10_000 });
}

export function zapiszDoPliku(): void {
  const { tresc } = dokument();
  pobierzPlik(JSON.stringify(tresc, null, 2), 'application/json', nazwaPliku(tresc.nazwa, 'json'));
}

export function pobierzPlik(tresc: string | Uint8Array<ArrayBuffer>, typ: string, nazwa: string): void {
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
  const s = dokument();
  if (useZapis.getState().konflikt || (jestZapisany(s) && !(naZyczenie && czekaZLinku(s)))) return;
  await wyslijToCoNaEkranie(s.zrodlo);
});

type Zapis = 'zapisano' | 'nie zapisano' | 'nie wiadomo';

export type Kopia = 'kopia na ekranie' | 'zapisano, a na ekranie co innego' | 'zmienił człowiek' | Exclude<Zapis, 'zapisano'>;

export const jestKopia = (k: Kopia): boolean => k === 'kopia na ekranie' || k === 'zapisano, a na ekranie co innego';

/** Zapisuje kopię pod nową nazwą i na niej pracujemy dalej. */
export const zapiszJako = (nazwa: string, wolno: () => boolean = () => true): Promise<Kopia> => wKolejce(async () => {
  if (!wolno()) return 'zmienił człowiek';
  const { sesja } = dokument();
  const zapis = await wyslijToCoNaEkranie(null, nazwa);
  // O kopię użytkownik prosi sam, więc brak zapisu nie może przejść bez słowa tak jak przy zapisie w tle.
  const { brak } = useZapis.getState();

  if (brak) powiadom({ tytul: zapis === 'nie wiadomo' ? 'Nie wiadomo, czy kopia się zapisała' : 'Nie zapisano kopii', opis: `${BRAK[brak]} Możesz zapisać belkę do pliku.` });

  if (zapis !== 'zapisano') return zapis;
  const teraz = dokument();

  return teraz.sesja === sesja && jestZapisany(teraz) ? 'kopia na ekranie' : 'zapisano, a na ekranie co innego';
});

export const nazwaKopii = (nazwa: string): string => `${nazwa.slice(0, 110)} (kopia)`;

/** Jedno zdanie o tym, dlaczego nie ma dokąd zapisać. */
export const BRAK: Record<PowodBraku, string> = {
  serwer: 'Serwer nie odpowiada.',
  pamiec: 'Ta przeglądarka nie pozwala zapisywać.',
  miejsce: 'W przeglądarce skończyło się miejsce.',
};

const STARSZA_NIZ_KAZDA = 0;

/** @param nazwaDlaKopii zapisana wersja ma tę nazwę i to na niej pracujemy dalej */
async function wyslijToCoNaEkranie(zrodlo: Zrodlo | null, nazwaDlaKopii?: string): Promise<Zapis> {
  const { sesja, tresc: zrodlowa, zmieniony } = dokument();
  const kopia = nazwaDlaKopii !== undefined;
  const projekt = !kopia || nazwaDlaKopii === zrodlowa.nazwa ? zrodlowa : { ...zrodlowa, nazwa: nazwaDlaKopii };
  const { id, ...pochodzenie } = kopia ? pracaNadKopia() : nowyNumerPoKazdejZmianie();

  if (!kopia) jeszczeNicNieZapisano();
  let odp = await pytaj(zrodlo ? magazyn.zapisz(zrodlo.id, zrodlo.rewizja, projekt, pochodzenie) : magazyn.dodaj(projekt, id, pochodzenie));

  const bezZmianOdWyslania = () => dokument().sesja === sesja && nowyNumerPoKazdejZmianie().odmiana === pochodzenie.odmiana;

  if (odp.stan === 'jestWNowszej') {
    const { aktualny } = odp;

    if (!bezZmianOdWyslania()) return 'zapisano';

    if (zmieniony) potwierdz(projekt, { id: aktualny.id, rewizja: STARSZA_NIZ_KAZDA });
    else {
      otworzTresc(aktualny.projekt, { id: aktualny.id, rewizja: aktualny.rewizja });
      zacznijOdTegoCoNaLiscie(aktualny);
    }

    return 'zapisano';
  }

  // Projekt usunięto w innym oknie, a tu nadal się na nim pracuje. Zapis tworzy go od nowa.
  if (odp.stan === 'brakProjektu' && zrodlo) odp = await pytaj(magazyn.dodaj(projekt, toSamoIdWKazdejKarciePoUsunieciu(zrodlo.id), pochodzenie));
  useZapis.setState({ odrzucony: odp.stan === 'odmowa', ...(odp.stan === 'ok' ? { brak: null } : {}) });
  switch (odp.stan) {
    case 'ok':
      if (dokument().sesja === sesja) {
        if (kopia) podmien(dokument().tresc === zrodlowa ? projekt : { ...dokument().tresc, nazwa: projekt.nazwa });
        potwierdz(projekt, { id: odp.dane.id, rewizja: odp.dane.rewizja });

        if (kopia) wrocDoPracy({ id: odp.dane.id, odmiana: pochodzenie.odmiana, przodkowie: [] }, projekt);
        else {
          if (!bezZmianOdWyslania()) jeszczeNicNieZapisano();
          poZapisie(pochodzenie.odmiana, odp.dane.odmiana);
        }

        // Od razu, bo karta otwarta za chwilę wzięłaby kopię, która nie wie o tym zapisie, i zapisałaby belkę drugi raz.
        zapiszKopie();
      }
      return 'zapisano';
    case 'jestWNowszej':
    case 'konflikt':
      useZapis.setState({ konflikt: odp.aktualny, okno: null });
      return 'nie zapisano';
    case 'brakZapisu':
      // Mówi o tym nagłówek. Powiadomienie wracałoby po każdej zmianie.
      return odp.powod === 'serwer' ? 'nie wiadomo' : 'nie zapisano';
    case 'brakProjektu':
    case 'odmowa':
      powiadom({ tytul: 'Nie zapisano projektu', opis: odp.stan === 'odmowa' ? odp.tresc : 'Nie ma już takiego projektu.' });
      return 'nie zapisano';
    default:
      return odp satisfies never;
  }
}

const dopiszDoListy = ({ projekt: surowy, zrodlo, praca }: Odlozone): Promise<boolean> => wKolejce(async () => {
  const w = sprawdzTresc(surowy);

  if (!w.ok) return true;
  const { tresc } = w;
  const pochodzenie = praca ? { odmiana: praca.odmiana, przodkowie: praca.przodkowie } : undefined;
  let odp = await pytaj(zrodlo ? magazyn.zapisz(zrodlo.id, zrodlo.rewizja, tresc, pochodzenie) : magazyn.dodaj(tresc, praca?.id, pochodzenie));

  if (odp.stan === 'brakProjektu' && zrodlo) odp = await pytaj(magazyn.dodaj(tresc, toSamoIdWKazdejKarciePoUsunieciu(zrodlo.id), pochodzenie));

  if (odp.stan === 'konflikt') odp = await pytaj(magazyn.dodaj({ ...tresc, nazwa: nazwaKopii(tresc.nazwa) }, praca?.odmiana));

  return odp.stan !== 'brakZapisu';
});

/** Ta sama praca pod inną nazwą. Historia cofania zostaje, także pod nową nazwą. */
function podmien(tresc: Tresc): void {
  const { nazwa } = tresc;

  if (jestPowierzchnia(tresc)) krokiPowierzchni.podmienWszedzie((p) => (p === krokiPowierzchni.teraz() ? tresc : { ...p, nazwa }));
  else if (jestTeczka(tresc)) krokiTeczki.podmienWszedzie((t) => (t === krokiTeczki.teraz() ? tresc : { ...t, nazwa }));
  else if (jestUkladem(tresc)) krokiUkladu.podmienWszedzie((u) => (u === krokiUkladu.teraz() ? tresc : { ...u, nazwa }));
  else krokiSamejBelki.podmienWszedzie((p) => (p === krokiSamejBelki.teraz() ? tresc : { ...p, nazwa }));
}

/** Rozstrzygnięcie konfliktu: moja wersja zastępuje nowszą, nowsza zastępuje moją albo zostają obie. */
export async function rozwiazKonflikt(wybor: 'moja' | 'nowsza' | 'obie'): Promise<void> {
  const { konflikt } = useZapis.getState();
  if (!konflikt) return;
  const { sesja, tresc } = dokument();
  useZapis.setState({ konflikt: null });
  if (wybor === 'moja') await wKolejce(async () => {
    if (dokument().sesja !== sesja) return;
    zastepuje(konflikt.odmiana);
    await wyslijToCoNaEkranie({ id: konflikt.id, rewizja: konflikt.rewizja });
  });
  else if (wybor === 'nowsza') otworzZapisanaWersje(konflikt);
  else await zapiszJako(nazwaKopii(tresc.nazwa));
}

export type Usuniecie = 'usunięto' | 'usunięto otwarty' | 'nie usunięto' | 'nie wiadomo';

/** Usunięta otwarta belka znika też z ekranu, inaczej następny zapis utworzyłby ją od nowa. */
export async function usunZListy(wpis: WpisListy): Promise<Usuniecie> {
  const odp = await wKolejce(() => pytaj(magazyn.usun(wpis.id)));

  if (odp.stan === 'odmowa') powiadom({ tytul: 'Nie usunięto projektu', opis: odp.tresc });

  if (odp.stan === 'brakZapisu' && odp.powod === 'serwer') return 'nie wiadomo';

  if (odp.stan !== 'ok' && odp.stan !== 'brakProjektu') return 'nie usunięto';
  useZapis.setState((s) => ({ lista: s.lista?.filter((w) => w.id !== wpis.id) ?? null }));
  const wroc = migawka();
  const byl = dokument().zrodlo?.id === wpis.id;
  if (byl) otworzTresc(projektStartowy(), null);
  // Usunięta belka zrobiła miejsce tej, która na nie czekała.
  else if (useZapis.getState().brak === 'miejsce') void zapisz();
  powiadom({
    tytul: `Usunięto „${wpis.nazwa}”`,
    czas: 8000,
    przycisk: 'Cofnij',
    onPrzycisk: async () => {
      const przywrocony = await pytaj(magazyn.przywroc(wpis.id));
      if (przywrocony.stan === 'ok' && byl) wroc();
      void odswiezListe();
    },
  });

  return byl ? 'usunięto otwarty' : 'usunięto';
}

// ---------------------------------------------------------------- kopia robocza

const KLUCZ = 'strzemie.roboczy';

const NIKT_TU_NIE_BYL = 'nikt';

const zKopia = z.object({ projekt: zJson, zrodlo: zZrodlo.nullable().catch(null), zapisany: z.boolean().catch(false), zLinku: z.boolean().catch(false), praca: zPraca.nullable().catch(null) });

const zPamiecKarty = z.union([z.literal(NIKT_TU_NIE_BYL), zKopia]);

interface KopiaOkna {
  readonly kopia: z.infer<typeof zPamiecKarty> | null;
  readonly odswiezona: boolean;
}

/** Karta pamięta własną kopię, żeby odświeżenie nie pokazało pracy z drugiego okna. Po zamknięciu karty zostaje kopia wspólna. */
function odczytajKopie(): KopiaOkna {
  try {
    const wKarcie = odczytaj(z.string(), sessionStorage.getItem(KLUCZ));
    const w = odczytajJson(zPamiecKarty, wKarcie.ok ? wKarcie.dane : (localStorage.getItem(KLUCZ) ?? JSON.stringify(NIKT_TU_NIE_BYL)));

    return { kopia: w.ok ? w.dane : null, odswiezona: wKarcie.ok };
  } catch {
    // Przeglądarka bez pamięci nie wie, czy ktoś już tu był. Zaczyna od belki, zamiast pytać przy każdym odświeżeniu.
    return { kopia: null, odswiezona: false };
  }
}

function zapiszKopie(): void {
  const s = dokument();
  // Kto zamknął kartę bez wyboru, następnym razem znowu zobaczy pytanie.
  if (nicNieNarysowano(s.tresc) || (useWidok.getState().strona === 'nowa' && s.sesja === 0 && !s.zmieniony)) return;
  const niezapisana = !jestZapisany(s);
  if (niezapisana) jeszczeNicNieZapisano();
  const tresc = JSON.stringify({ projekt: s.tresc, zrodlo: s.zrodlo, zapisany: !niezapisana, zLinku: czekaZLinku(s), praca: nowyNumerPoKazdejZmianie() });
  try {
    sessionStorage.setItem(KLUCZ, tresc);
    localStorage.setItem(KLUCZ, tresc);
  } catch {
    // Pamięć przeglądarki bywa pełna albo wyłączona. Praca idzie dalej, a zapis na liście i do pliku działa bez niej.
  }
}

/** Przerwa w pracy, po której zmiany trafiają na listę, ms. */
const CISZA = 1200;

const PONOW_BEZ_SERWERA_PO_MS = 5000;

function ponawiajBezSerwera(): void {
  let zegar: ReturnType<typeof setTimeout> | undefined;

  const zaplanuj = (): void => {
    clearTimeout(zegar);

    if (useZapis.getState().brak !== 'serwer') return;
    zegar = setTimeout(() => void odswiezListe().then(() => (useZapis.getState().brak === null ? zapiszOdlozone(dopiszDoListy) : undefined)).then(zaplanuj), PONOW_BEZ_SERWERA_PO_MS);
  };

  useZapis.subscribe((s, przed) => { if (s.brak !== przed.brak) zaplanuj(); });
}

async function sprawdzKopieZLista({ id, rewizja }: Zrodlo): Promise<void> {
  const { tresc } = dokument();

  const { odmiana } = nowyNumerPoKazdejZmianie();

  const odp = await pytaj(magazyn.odczytaj(id));

  if (odp.stan !== 'ok' || dokument().tresc !== tresc) return;

  const tyleSamoNaLiscie = odp.dane.odmiana === undefined ? odp.dane.rewizja === rewizja : odp.dane.odmiana === odmiana;

  if (tyleSamoNaLiscie) return;
  jeszczeNicNieZapisano();
  await zapisz();
}

async function otworzOstatniZListyGdyPamiecOknaZniknela(): Promise<void> {
  const odp = await pytaj(magazyn.lista());

  const [ostatni] = odp.stan === 'ok' ? odp.dane : [];

  const { sesja, zmieniony } = dokument();

  if (ostatni && useWidok.getState().strona === 'nowa' && sesja === 0 && !zmieniony) {
    await otworzZapisany(ostatni.id);
  }
}

function wrocDoKopii({ projekt, zrodlo, zapisany, zLinku, praca }: z.infer<typeof zKopia>): void {
  const wynik = sprawdzTresc(projekt);

  if (!wynik.ok) return;

  if (zLinku) zLinkow.add(wynik.tresc);
  otworzTresc(wynik.tresc, zrodlo, !zapisany);
  powiedzCoPoprawiono(wynik.zmiany);
  const nietknieta = zapisany && !zrodlo;

  if (praca && !nietknieta) wrocDoPracy(praca);
}

/** Odtwarza pracę sprzed odświeżenia i od tej chwili zapisuje każdą zmianę. Wywoływane raz, przy starcie. */
export function uruchomZapis(): void {
  const { kopia, odswiezona } = odczytajKopie();

  // Kto przyszedł z linkiem, wie, co chce zobaczyć.
  if (kopia === NIKT_TU_NIE_BYL && location.hash.length < 2) {
    useWidok.setState({ strona: 'nowa' });
    void otworzOstatniZListyGdyPamiecOknaZniknela();
  }

  if (kopia !== null && kopia !== NIKT_TU_NIE_BYL) {
    wrocDoKopii(kopia);
    const { zrodlo } = dokument();

    if (zrodlo && kopia.zapisany && !odswiezona) void sprawdzKopieZLista(zrodlo);
  }

  let zegarKopii: ReturnType<typeof setTimeout> | undefined;
  let zegarZapisu: ReturnType<typeof setTimeout> | undefined;
  const zaplanujZapis = () => {
    clearTimeout(zegarZapisu);
    zegarZapisu = setTimeout(() => void zapisz(), CISZA);
  };
  zaplanujZapis();
  let przed = dokument();
  naZmianeDokumentu(() => {
    const s = dokument();
    const bezZmian = s.tresc === przed.tresc && (s.zapisana === przed.zapisana || s.zapisana === null) && s.zrodlo === przed.zrodlo;
    przed = s;
    if (bezZmian) return;
    clearTimeout(zegarKopii);
    zegarKopii = setTimeout(zapiszKopie, 400);
    zaplanujZapis();
  });
  zabierzSwoje();
  window.addEventListener('pagehide', () => {
    zapiszKopie();
    const s = dokument();

    if (!jestZapisany(s)) odlozDoPowrotuKarty(doOdlozenia(s));
  });
  window.addEventListener('pageshow', zabierzSwoje);
  pilnujOdlozonych(dopiszDoListy);
  ponawiajBezSerwera();
  // Serwer uruchomiony w międzyczasie zauważamy, gdy użytkownik wraca do okna.
  window.addEventListener('focus', () => {
    if (useZapis.getState().brak) void odswiezListe();
    else void zapisz();
  });
}
