/**
 * Konstrukcja z prętów i historia jej zmian. Program ma na ekranie jeden dokument: tę konstrukcję albo belkę ze `stan/projekt.ts`.
 *
 * Pręt konstrukcji da się otworzyć jak belkę. Wszystkie widoki belki pokazują wtedy zwykły `Projekt` z `stan/projekt.ts`, z własną historią,
 * a każda jego zmiana od razu wraca do pręta. Po powrocie cała praca w belce to jeden krok cofania.
 */
import { create } from 'zustand';
import type { Projekt, Przypadek, WynikAnalizy } from '@strzemie/silnik';
import type { Uklad } from '@strzemie/uklady';
import { otworzProjekt, useProjekt, type Zrodlo } from './projekt.ts';

/** Pręt otwarty jak belka. Funkcje daje katalog `uklad/`, więc belka działa bez jego kodu. */
export interface OtwartyPret {
  /** Nazwa z rysunku, na przykład „Rygiel BC”. */
  nazwa: string;
  /** Konstrukcja, w której pręt wygląda jak ta belka. */
  doUkladu(belka: Projekt): Uklad;
  /** Belka z siłami, które oddaje jej ta konstrukcja. */
  zUkladu(uklad: Uklad): Projekt;
  /** Siły z ramy na stacjach tej belki. null = konstrukcja z nią nie stoi. */
  sily(belka: Projekt): Przypadek[] | null;
  /** Belka, którą zbada próba do zniszczenia. */
  doProby(belka: Projekt): Projekt;
  /** Bez warunków, które dotyczą belki leżącej na podporze, a nie rygla zespolonego ze słupem. */
  popraw(wynik: WynikAnalizy): WynikAnalizy;
  /** Słupy pod i nad końcami pręta, po nazwie węzła. Na bryle stoją w miejscu podpór. */
  slupy: ReadonlyMap<string, { dol: boolean; gora: boolean }>;
  /** Czego program przy tym pręcie jeszcze nie sprawdza. */
  uwaga: string;
  /** Czy zbrojenie jest jeszcze przykładowe, bo nikt go nie wybrał. */
  przyklad(belka: Projekt): boolean;
}

interface StanUkladu {
  /** null = na ekranie jest belka. */
  uklad: Uklad | null;
  /** Jak w `stan/projekt.ts`: wersja, której nie trzeba zapisywać. */
  zapisany: Uklad | null;
  zrodlo: Zrodlo | null;
  sesja: number;
  przeszlosc: Uklad[];
  przyszlosc: Uklad[];
  gest: string | null;
  pret: OtwartyPret | null;
  /** Słup konstrukcji otwarty we własnym widoku, po nazwie pręta. Zmienia od razu ten dokument, więc cofa się tak jak rysunek. */
  slup: string | null;
}

const LIMIT_HISTORII = 200;
const PUSTY: StanUkladu = { uklad: null, zapisany: null, zrodlo: null, sesja: 0, przeszlosc: [], przyszlosc: [], gest: null, pret: null, slup: null };

export const useUklad = create<StanUkladu>(() => PUSTY);

/** Zmienia konstrukcję. Zmiany z tym samym `gest` tworzą jeden krok cofania, aż do `zakonczGestUkladu`. */
export function zmienUklad(zmiana: (u: Uklad) => Uklad, gest: string | null = null): void {
  useUklad.setState((s) => {
    if (!s.uklad) return s;
    const uklad = zmiana(s.uklad);
    if (uklad === s.uklad) return s;
    const kontynuacja = gest !== null && gest === s.gest;
    return { uklad, gest, przeszlosc: kontynuacja ? s.przeszlosc : [...s.przeszlosc, s.uklad].slice(-LIMIT_HISTORII), przyszlosc: [] };
  });
}

/** Próba do zniszczenia zgina belkę tylko w pionie, więc pręt ramy bada bez siły podłużnej. */
export const doProby = (belka: Projekt): Projekt => useUklad.getState().pret?.doProby(belka) ?? belka;

export const zakonczGestUkladu = (): void => useUklad.setState({ gest: null });

/** Przerwany gest nie zostawia śladu, także w historii. */
export function odwolajGest(gest: string): void {
  useUklad.setState((s) => (s.gest === gest && s.przeszlosc.length > 0 ? { uklad: s.przeszlosc.at(-1)!, przeszlosc: s.przeszlosc.slice(0, -1), gest: null } : s));
}

export function cofnijUklad(): void {
  useUklad.setState((s) => {
    const uklad = s.przeszlosc.at(-1);
    return uklad && s.uklad ? { uklad, gest: null, przeszlosc: s.przeszlosc.slice(0, -1), przyszlosc: [s.uklad, ...s.przyszlosc] } : s;
  });
}

export function ponowUklad(): void {
  useUklad.setState((s) => {
    const [uklad, ...reszta] = s.przyszlosc;
    return uklad && s.uklad ? { uklad, gest: null, przeszlosc: [...s.przeszlosc, s.uklad], przyszlosc: reszta } : s;
  });
}

let ostatniaSesja = 0;

export function otworzUklad(uklad: Uklad, zrodlo: Zrodlo | null = null, doZapisania = false): void {
  ostatniaSesja++;
  useUklad.setState({ ...PUSTY, uklad, zrodlo, sesja: ostatniaSesja, zapisany: doZapisania ? null : uklad });
}

export const potwierdzZapisUkladu = (zapisany: Uklad, zrodlo: Zrodlo): void => useUklad.setState({ zapisany, zrodlo });

// ---------------------------------------------------------------- pręt jak belka

/** Zmienia się tylko przy otwieraniu pręta, żeby otwarcie jego belki nie wyglądało na otwarcie innego dokumentu. */
let otwieram = false;

/** Pręt samodzielnego słupa. Pręty narysowane noszą litery swoich węzłów, więc nikt ich z nim nie pomyli. */
const SAM = 'slup';
/** Pręt słupa, który jest na ekranie. null = na ekranie jest rysunek konstrukcji albo belka. */
export function slupNaEkranie({ uklad, pret, slup }: Pick<StanUkladu, 'uklad' | 'pret' | 'slup'>): string | null {
  if (!uklad || pret) return null;
  if (jestSamymSlupem(uklad)) return SAM;
  return slup !== null && uklad.prety.some((p) => p.id === slup) ? slup : null;
}
export const jestSamymSlupem = ({ prety, elementy }: Pick<Uklad, 'prety' | 'elementy'>): boolean => prety.length === 1 && prety[0]!.id === SAM && elementy?.[0]?.rodzaj === 'slup';
export const useSlupNaEkranie = (): string | null => useUklad(slupNaEkranie);
export const pokazSlup = (slup: string | null): void => useUklad.setState({ slup, gest: null });

export function otworzPret(pret: OtwartyPret): void {
  const { uklad } = useUklad.getState();
  if (!uklad) return;
  // Najpierw siły, potem belka: pierwszy widok, który o nią zapyta, musi już wiedzieć, skąd je wziąć.
  useUklad.setState({ pret, gest: null });
  otwieram = true;
  otworzProjekt(pret.zUkladu(uklad), null);
  otwieram = false;
}

/** Praca w belce, którą ktoś w całości cofnął, nie zostawia pustego kroku w historii. */
export const zamknijPret = (): void => useUklad.setState((s) => ({ pret: null, gest: null, ...(s.przeszlosc.at(-1) === s.uklad ? { przeszlosc: s.przeszlosc.slice(0, -1) } : {}) }));

const PRACA_W_BELCE = 'belka';

useProjekt.subscribe((s, przed) => {
  if (otwieram || s.projekt === przed.projekt) return;
  if (s.sesja !== przed.sesja) {
    // Ktoś otworzył zwykłą belkę, więc to ona jest teraz dokumentem.
    if (useUklad.getState().uklad) useUklad.setState(PUSTY);
    return;
  }
  const { pret } = useUklad.getState();
  if (!pret) return;
  const nowy = pret.doUkladu(s.projekt);
  zmienUklad(() => nowy, PRACA_W_BELCE);
  // Inny przekrój to inna sztywność, więc rama oddaje teraz prętowi inne siły.
  const belka = pret.zUkladu(nowy);
  if (JSON.stringify(belka.obciazenia) !== JSON.stringify(s.projekt.obciazenia)) useProjekt.setState({ projekt: belka });
});
