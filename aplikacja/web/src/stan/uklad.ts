/**
 * Konstrukcja z prętów i historia jej zmian. Program ma na ekranie jeden dokument: tę konstrukcję albo belkę ze `stan/projekt.ts`.
 *
 * Pręt konstrukcji i element stropu z `stan/teczka.ts` otwierają się jak belka, słup albo stopa. To drugie okno na ten sam dokument: jego widok liczy
 * się z dokumentu, a zmiana, cofanie i gest należą do dokumentu.
 */
import type { ComponentType } from 'react';
import { BEZ_HISTORII, historiaZ, krokiW, type Edycja, type Okno, type PolaHistorii, type Zmien } from './kroki.ts';
import { create } from './magazyn.ts';
import type { Projekt, RodzajObciazenia, WynikAnalizy, RygielPrzySlupie } from '@strzemie/silnik';
import type { Teczka } from '@strzemie/strop';
import { rodzajMaterialuPreta, type Uklad } from '@strzemie/uklady';
import type { RozdzialZPozycji } from './rozdzial.ts';
import type { MnoznikiPokazanego } from '@strzemie/edycja/rygiel';
import { przeliczStropyRamy } from '@strzemie/edycja/warstwy-rygla';
import { otworzProjekt, useProjekt, zakonczGest, type Zrodlo } from './projekt.ts';
import type { GrupaDanych } from './widok.ts';
import { wymagane } from '@strzemie/silnik/krotki';

export interface ElementNaEkranie {
  id: string;
  nr: number;
}

/** Pręt ramy albo element stropu otwarty jak belka. Funkcje daje katalog `uklad/` albo `teczka/`, więc belka działa bez ich kodu. */
export interface OtwartyPret {
  element: ElementNaEkranie;
  czym: 'belka' | 'pasmo';
  /** Nazwa z rysunku, na przykład „Rygiel BC”. */
  nazwa: string;
  /** Mnożniki przypadków w kombinacji, z którą otwarto rygiel z zestawienia. Pokazuje ją stan obliczeniowy. Brak = ta z największym momentem. */
  pokazany?: MnoznikiPokazanego;
  policz(belka: Projekt, pokazany?: OtwartyPret['pokazany']): WynikAnalizy;
  wTle?: {
    readonly dolicz: (belka: Projekt) => (() => void) | undefined;
    readonly jestNowsze: (belka: Projekt, wynik: WynikAnalizy) => boolean;
  };
  /** Belka, którą zbada próba do zniszczenia. */
  doProby(belka: Projekt): Projekt;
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
  rozdzialy?: () => readonly RozdzialZPozycji[];
  /** Nikt nie wybrał jeszcze prętów, więc widać te na początek. */
  przyklad(uklad: Uklad): boolean;
}

export type Powrot = () => void;

export interface Otwierany<Opis, Widok> {
  readonly okno: Okno<Widok>;
  readonly opis: () => Opis | null;
  readonly powrot?: Powrot;
}

interface StanUkladu extends PolaHistorii<Uklad> {
  /** null = na ekranie jest belka albo strop. */
  uklad: Uklad | null;
  /** Jak w `stan/projekt.ts`: wersja, której nie trzeba zapisywać. */
  zapisany: Uklad | null;
  zrodlo: Zrodlo | null;
  sesja: number;
  pret: OtwartyPret | null;
  /** Słup konstrukcji otwarty we własnym widoku, po nazwie pręta. Zmienia od razu ten dokument, więc cofa się tak jak rysunek. */
  slup: string | null;
  /** Węzeł, w którym stoi stopa otwarta we własnym widoku. Tak jak słup, zmienia od razu ten dokument. */
  stopa: string | null;
  stal: string | null;
  zeStropu: ZeStropu | null;
  okno: Okno<Uklad> | null;
  /** Dokąd wraca ekran po zamknięciu elementu. */
  powrot: Powrot | null;
  odswiezElement: ((gest: string | null) => void) | null;
}

const PUSTY: StanUkladu = { ...BEZ_HISTORII, uklad: null, zapisany: null, zrodlo: null, sesja: 0, pret: null, slup: null, stopa: null, stal: null, zeStropu: null, okno: null, powrot: null, odswiezElement: null };

export const useUklad = create<StanUkladu>(() => PUSTY);

export const krokiUkladu = krokiW(useUklad, (s) => s.uklad && historiaZ(s.uklad, s), ({ teraz, ...h }) => ({ uklad: teraz, ...h }));

const edycja = (): Edycja<Uklad> => useUklad.getState().okno ?? krokiUkladu;

/** Zmienia konstrukcję. Zmiany z tym samym `gest` tworzą jeden krok cofania, aż do `zakonczGestUkladu`. */
export const zmienUklad: Zmien<Uklad> = (zmiana, gest, od) => edycja().zmien((u) => przeliczStropyRamy(zmiana(u), u), gest, od);

/** Na ekranie jest płyta ze stropu. Ma pręty w rozstawie, więc nie ma dla niej wykazu ani rozrysowania sztuk. */
export const useJestPlyta = (): boolean => useUklad((s) => s.pret?.czym === 'pasmo');

/** Próba do zniszczenia zgina belkę tylko w pionie, więc pręt ramy bada bez siły podłużnej. */
export const doProby = (belka: Projekt): Projekt => useUklad.getState().pret?.doProby(belka) ?? belka;

export const zakonczGestUkladu = (): void => edycja().zakoncz();

export const odwolajGest = (gest?: string): void => edycja().przerwij(gest);

let ostatniaSesja = 0;

export function otworzUklad(uklad: Uklad, zrodlo: Zrodlo | null = null, doZapisania = false): void {
  ostatniaSesja++;
  useUklad.setState({ ...PUSTY, uklad, zrodlo, sesja: ostatniaSesja, zapisany: doZapisania ? null : uklad });
}

export const useZeStropu = (): ZeStropu | null => useUklad((s) => s.zeStropu);

/** Na ekran wchodzi inny dokument. */
export function zamknijUklad(): void {
  const { uklad, pret } = useUklad.getState();
  if (uklad || pret) useUklad.setState(PUSTY);

  if (pret) useProjekt.setState({ okno: null });
}

export const potwierdzZapisUkladu = (zapisany: Uklad, zrodlo: Zrodlo): void => useUklad.setState({ zapisany, zrodlo });

// ---------------------------------------------------------------- pręt jak belka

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
export function pokazSlup(slup: string, powrot?: Powrot): void {
  const stary = zdejmijElement();
  krokiUkladu.zakoncz();
  useUklad.setState({ slup, powrot: powrot ?? stary });
}

/** Element stopy, która jest na ekranie. Samodzielna stopa to dokument z kawałkiem słupa, a stopa w ramie musi być otwarta. */
export function stopaNaEkranie({ uklad, pret, slup, stopa }: Pick<StanUkladu, 'uklad' | 'pret' | 'slup' | 'stopa'>): string | null {
  if (!uklad?.elementy || pret || slup !== null) return null;
  const stopy = uklad.elementy.flatMap((e) => (e.rodzaj === 'stopa' ? [e] : []));
  return (jestSamaStopa(uklad) ? stopy[0] : stopy.find((e) => e.wezel === stopa))?.id ?? null;
}

export function pretStalowyNaEkranie({ uklad, pret, stal }: Pick<StanUkladu, 'uklad' | 'pret' | 'stal'>): string | null {
  const otwarty = pret === null && stal !== null && uklad?.prety.find((p) => p.id === stal);

  return uklad && otwarty && rodzajMaterialuPreta(uklad, otwarty) === 'stal' ? stal : null;
}

export function pokazStal(stal: string, powrot?: Powrot): void {
  const stary = zdejmijElement();
  krokiUkladu.zakoncz();
  useUklad.setState({ stal, powrot: powrot ?? stary });
}

export { jestSamaBelkaStalowa } from '@strzemie/edycja/rodzaj-ukladu';

export const jestSamaStopa = ({ prety, obwiednia, elementy }: Pick<Uklad, 'prety' | 'obwiednia' | 'elementy'>): boolean => prety.length === 1 && !obwiednia && elementy?.some((e) => e.rodzaj === 'stopa') === true;
export function pokazStope(stopa: string, powrot?: Powrot): void {
  const stary = zdejmijElement();
  krokiUkladu.zakoncz();
  useUklad.setState({ stopa, powrot: powrot ?? stary });
}

function zdejmijElement(): Powrot | null {
  const { pret, zeStropu, slup, stopa, stal, powrot } = useUklad.getState();

  if (pret) {
    zakonczGest();
    useUklad.setState({ pret: null, powrot: null, odswiezElement: null });
    useProjekt.setState({ okno: null });
  } else if (zeStropu) {
    zakonczGestUkladu();
    useUklad.setState(PUSTY);
  } else if (slup !== null || stopa !== null || stal !== null) {
    krokiUkladu.zakoncz();
    useUklad.setState({ slup: null, stopa: null, stal: null, powrot: null });
  }

  return powrot;
}

export const zamknijElement = (): void => zdejmijElement()?.();

export function otworzPret({ okno, opis, powrot }: Otwierany<OtwartyPret, Projekt>): boolean {
  const stary = zdejmijElement();
  okno.zakoncz();
  const [pret, belka] = [opis(), okno.widok()];

  if (!pret || !belka) {
    stary?.();

    return false;
  }

  const odswiezElement = (gest: string | null): void => {
    const [nowy, projekt] = [opis(), okno.widok()];

    if (!nowy || !projekt) return zamknijElement();
    useUklad.setState({ pret: nowy });
    useProjekt.setState({ projekt, zapisany: projekt, gest });
  };

  useUklad.setState({ pret, odswiezElement, powrot: powrot ?? stary });
  otworzProjekt(belka, null, false, okno);

  return true;
}

export function otworzZeStropu({ okno, opis, powrot }: Otwierany<ZeStropu, Uklad>): boolean {
  const stary = zdejmijElement();
  okno.zakoncz();
  const [zeStropu, uklad] = [opis(), okno.widok()];

  if (!zeStropu || !uklad) {
    stary?.();

    return false;
  }

  const odswiezElement = (gest: string | null): void => {
    const [nowy, widok] = [opis(), okno.widok()];

    if (!nowy || !widok) return zamknijElement();
    useUklad.setState({ zeStropu: nowy, uklad: widok, zapisany: widok, gest });
  };

  ostatniaSesja++;
  useUklad.setState({ ...PUSTY, uklad, zapisany: uklad, sesja: ostatniaSesja, zeStropu, okno, odswiezElement, powrot: powrot ?? stary });

  return true;
}

interface DokumentPodElementem {
  readonly dokument: Uklad | Teczka | null;
  readonly gest: string | null;
}

export function pokazPodElementem(teraz: DokumentPodElementem, przed: DokumentPodElementem): void {
  const { pret, zeStropu, odswiezElement } = useUklad.getState();

  if (teraz.dokument !== przed.dokument) odswiezElement?.(teraz.gest);
  else if (teraz.gest === przed.gest) return;
  else if (pret) useProjekt.setState({ gest: teraz.gest });
  else if (zeStropu) useUklad.setState({ gest: teraz.gest });
}

// Ktoś otworzył zwykłą belkę, więc to ona jest teraz dokumentem.
useProjekt.subscribe((s, przed) => { if (s.sesja !== przed.sesja && s.okno === null) zamknijUklad(); });

useUklad.subscribe((s, przed) => { if (s.pret && s.uklad && s.sesja === przed.sesja) pokazPodElementem({ dokument: s.uklad, gest: s.gest }, { dokument: przed.uklad, gest: przed.gest }); });

const zniknalZDokumentu = (s: StanUkladu): boolean => (s.slup !== null && slupNaEkranie(s) === null) || (s.stopa !== null && stopaNaEkranie(s) === null) || (s.stal !== null && pretStalowyNaEkranie(s) === null);

useUklad.subscribe((s, przed) => { if (s.uklad !== przed.uklad && s.sesja === przed.sesja && zniknalZDokumentu(s)) zamknijElement(); });
