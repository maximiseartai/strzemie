/**
 * Konstrukcja z prętów i historia jej zmian. Program ma na ekranie jeden dokument: tę konstrukcję albo belkę ze `stan/projekt.ts`.
 *
 * Pręt konstrukcji da się otworzyć jak belkę, tak samo jak element stropu z `stan/teczka.ts`. Wszystkie widoki belki pokazują wtedy zwykły
 * `Projekt` z `stan/projekt.ts`, z własną historią, a każda jego zmiana od razu wraca do dokumentu, z którego jest. Po powrocie cała praca w
 * belce to jeden krok cofania.
 */
import type { ComponentType } from 'react';
import { create } from './magazyn.ts';
import type { Projekt, Przypadek, RodzajObciazenia, WynikAnalizy, RygielPrzySlupie, SlupNaStopie } from '@strzemie/silnik';
import type { Uklad } from '@strzemie/uklady';
import type { RozdzialZPozycji } from './rozdzial.ts';
import { teSame } from '@strzemie/edycja/slad';
import { przeliczStropyRamy } from '@strzemie/edycja/warstwy-rygla';
import { otworzProjekt, useProjekt, type Zrodlo } from './projekt.ts';
import type { GrupaDanych } from './widok.ts';
import { wymagane } from '@strzemie/silnik/krotki';

export interface ElementNaEkranie {
  id: string;
  nr: number;
}

/** Pręt ramy albo element stropu otwarty jak belka. Funkcje daje katalog `uklad/` albo `teczka/`, więc belka działa bez ich kodu. */
export interface OtwartyPret {
  element: ElementNaEkranie;
  /** Nazwa z rysunku, na przykład „Rygiel BC”. */
  nazwa: string;
  /** Mnożniki `sily` w kombinacji, z którą otwarto rygiel z zestawienia. Pokazuje ją stan obliczeniowy. Brak = ta z największym momentem. */
  pokazany?(sily: readonly Przypadek[]): Float64Array | undefined;
  /** Belka z siłami, od której zaczyna się praca. */
  poczatek: Projekt;
  /** Wpisuje zmienioną belkę do dokumentu, z którego jest, i oddaje ją z siłami po tej zmianie. Ta sama belka = siły zostały. */
  przyjmij(belka: Projekt): Projekt;
  /** Koniec pracy w belce. Praca, którą ktoś w całości cofnął, nie zostawia pustego kroku w historii. */
  zamknij(): void;
  otworzPonownie(): void;
  /** Siły z ramy na stacjach tej belki. null = konstrukcja z nią nie stoi albo belka liczy siły sama. */
  sily(belka: Projekt): Przypadek[] | null;
  /** Własne obliczenia elementu, który nie jest zwykłą belką. */
  analizuj?(belka: Projekt): WynikAnalizy;
  /** Belka, którą zbada próba do zniszczenia. */
  doProby(belka: Projekt): Projekt;
  /** Bez warunków, które dotyczą belki leżącej na podporze, a nie rygla zespolonego ze słupem. */
  popraw(wynik: WynikAnalizy): WynikAnalizy;
  /** Słupy pod i nad końcami pręta, po nazwie węzła. Na bryle stoją w miejscu podpór. */
  slupy: ReadonlyMap<string, { dol: boolean; gora: boolean }>;
  /** Czego program przy tym pręcie jeszcze nie sprawdza albo skąd ma siły. */
  uwaga: string;
  /** Grupy danych, które przy tym elemencie wyglądają inaczej niż w belce. */
  grupy?: Partial<Record<GrupaDanych, InnaGrupa>>;
  /** Obciążenia, których ten element nie przyjmuje. */
  bezObciazen?: readonly RodzajObciazenia[];
  /** Pręty na zginanie płyty w poprzek tej belki podaje płyta ze stropu, więc nie wpisuje się ich ręcznie. */
  zPretamiPlyty?: boolean;
  szerokoscPlyty?: () => number;
  rozdzialy?: (wynik: Extract<WynikAnalizy, { ok: true }>) => readonly RozdzialZPozycji[];
  /** Czy zbrojenie jest jeszcze przykładowe, bo nikt go nie wybrał. */
  przyklad(belka: Projekt): boolean;
}

export interface InnaGrupa {
  streszczenie: (belka: Projekt) => string;
  /** Brak = pola takie jak w belce. */
  Tresc?: ComponentType;
}

export interface SlupNadStopa extends SlupNaStopie {
  readonly przyklad: boolean;
}

/** Słup albo stopa ze stropu na swoim ekranie. Dokumentem zostaje strop, więc układ nie jest nigdzie zapisywany osobno, a każda jego zmiana od razu wraca do stropu. */
export interface ZeStropu {
  element: ElementNaEkranie;
  /** Na przykład „Słup 2”. */
  nazwa: string;
  /** Która to sztuka. Pusty, gdy jest jedna. */
  uwaga: string;
  /** Otwiera stopę, na której stoi ten słup. null = nie stoi na żadnej. */
  naStope: (() => void) | null;
  rygielNadSlupem?: () => RygielPrzySlupie | null;
  slupNaStopie?: () => SlupNadStopa | null;
  rozdzialy?: () => readonly RozdzialZPozycji[];
  /** Nikt nie wybrał jeszcze prętów, więc widać te na początek. */
  przyklad(uklad: Uklad): boolean;
  /** Wpisuje zmieniony układ do stropu i oddaje go z siłami po tej zmianie. Ten sam układ = siły zostały. */
  przyjmij(uklad: Uklad): Uklad;
  zamknij(): void;
  otworzPonownie(): void;
}

interface StanUkladu {
  /** null = na ekranie jest belka albo strop. */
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
  /** Węzeł, w którym stoi stopa otwarta we własnym widoku. Tak jak słup, zmienia od razu ten dokument. */
  stopa: string | null;
  zeStropu: ZeStropu | null;
}

const LIMIT_HISTORII = 200;
const PUSTY: StanUkladu = { uklad: null, zapisany: null, zrodlo: null, sesja: 0, przeszlosc: [], przyszlosc: [], gest: null, pret: null, slup: null, stopa: null, zeStropu: null };

export const useUklad = create<StanUkladu>(() => PUSTY);

/** Zmienia konstrukcję. Zmiany z tym samym `gest` tworzą jeden krok cofania, aż do `zakonczGestUkladu`. */
export function zmienUklad(zmiana: (u: Uklad) => Uklad, gest: string | null = null): void {
  useUklad.setState((s) => {
    if (!s.uklad) return s;
    const uklad = przeliczStropyRamy(zmiana(s.uklad), s.uklad);
    if (uklad === s.uklad) return s;
    const kontynuacja = gest !== null && gest === s.gest;
    return { uklad, gest, przeszlosc: kontynuacja ? s.przeszlosc : [...s.przeszlosc, s.uklad].slice(-LIMIT_HISTORII), przyszlosc: [] };
  });
}

/** Na ekranie jest płyta ze stropu. Ma pręty w rozstawie, więc nie ma dla niej wykazu ani rozrysowania sztuk. */
export const useJestPlyta = (): boolean => useUklad((s) => s.pret?.analizuj !== undefined);

/** Próba do zniszczenia zgina belkę tylko w pionie, więc pręt ramy bada bez siły podłużnej. */
export const doProby = (belka: Projekt): Projekt => useUklad.getState().pret?.doProby(belka) ?? belka;

export const zakonczGestUkladu = (): void => useUklad.setState({ gest: null });

/** Przerwany gest nie zostawia śladu, także w historii. */
export function odwolajGest(gest: string): void {
  useUklad.setState((s) => (s.gest === gest && s.przeszlosc.length > 0 ? { uklad: wymagane(s.przeszlosc.at(-1), 'poprzedni stan'), przeszlosc: s.przeszlosc.slice(0, -1), gest: null } : s));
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

/** Słup albo stopa ze stropu. Historia zaczyna się od nowa, a po powrocie cała praca tutaj to jeden krok cofania w stropie. */
export function otworzZeStropu(uklad: Uklad, zeStropu: ZeStropu): void {
  ostatniaSesja++;
  useUklad.setState({ ...PUSTY, uklad, zapisany: uklad, sesja: ostatniaSesja, zeStropu });
}
export function wrocDoStropu(): void {
  const { zeStropu } = useUklad.getState();
  useUklad.setState(PUSTY);
  zeStropu?.zamknij();
}
export const useZeStropu = (): ZeStropu | null => useUklad((s) => s.zeStropu);

/** Na ekran wchodzi inny dokument. */
export function zamknijUklad(): void {
  const { uklad, pret } = useUklad.getState();
  if (uklad || pret) useUklad.setState(PUSTY);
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
export const jestSamymSlupem = ({ prety, elementy }: Pick<Uklad, 'prety' | 'elementy'>): boolean => prety.length === 1 && wymagane(prety[0], 'pręt').id === SAM && elementy?.[0]?.rodzaj === 'slup';
export const useSlupNaEkranie = (): string | null => useUklad(slupNaEkranie);
export const pokazSlup = (slup: string | null): void => useUklad.setState({ slup, stopa: null, gest: null });

/** Element stopy, która jest na ekranie. Samodzielna stopa to dokument z kawałkiem słupa, a stopa w ramie musi być otwarta. */
export function stopaNaEkranie({ uklad, pret, slup, stopa }: Pick<StanUkladu, 'uklad' | 'pret' | 'slup' | 'stopa'>): string | null {
  if (!uklad?.elementy || pret || slup !== null) return null;
  const stopy = uklad.elementy.flatMap((e) => (e.rodzaj === 'stopa' ? [e] : []));
  return (jestSamaStopa(uklad) ? stopy[0] : stopy.find((e) => e.wezel === stopa))?.id ?? null;
}

export { jestSamaBelkaStalowa } from '@strzemie/edycja/rodzaj-ukladu';

export const jestSamaStopa = ({ prety, obwiednia, elementy }: Pick<Uklad, 'prety' | 'obwiednia' | 'elementy'>): boolean => prety.length === 1 && !obwiednia && elementy?.some((e) => e.rodzaj === 'stopa') === true;
export const pokazStope = (stopa: string | null): void => useUklad.setState({ stopa, slup: null, gest: null });

export function otworzPret(pret: OtwartyPret): void {
  // Najpierw siły, potem belka: pierwszy widok, który o nią zapyta, musi już wiedzieć, skąd je wziąć.
  useUklad.setState({ pret, gest: null });
  otwieram = true;
  otworzProjekt(pret.poczatek, null);
  otwieram = false;
}

export function zamknijPret(): void {
  const { pret } = useUklad.getState();
  pret?.zamknij();
  useUklad.setState({ pret: null });
}

/** Wszystko, co zrobiono w otwartej belce, to jeden gest, więc i jeden krok cofania. */
export const PRACA_W_BELCE = 'belka';
export const zakonczPraceWBelce = (): void => useUklad.setState((s) => {
  const przedPraca = s.przeszlosc.at(-1);

  return { gest: null, ...(przedPraca && teSame(przedPraca, s.uklad) ? { uklad: przedPraca, przeszlosc: s.przeszlosc.slice(0, -1) } : {}) };
});

useProjekt.subscribe((s, przed) => {
  if (otwieram || s.projekt === przed.projekt) return;
  if (s.sesja !== przed.sesja) {
    // Ktoś otworzył zwykłą belkę, więc to ona jest teraz dokumentem.
    zamknijUklad();
    return;
  }
  const belka = useUklad.getState().pret?.przyjmij(s.projekt) ?? s.projekt;
  if (belka !== s.projekt) useProjekt.setState({ projekt: belka });
});

useUklad.subscribe((s, przed) => {
  if (!s.zeStropu || s.zeStropu !== przed.zeStropu || !s.uklad || s.uklad === przed.uklad) return;
  const uklad = s.zeStropu.przyjmij(s.uklad);
  if (uklad !== s.uklad) useUklad.setState({ uklad });
});
