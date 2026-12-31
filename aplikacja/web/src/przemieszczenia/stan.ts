/** Na co patrzy ktoś na tym ekranie i co w zadaniu zmienił. Belka z programu zostaje nietknięta: pierwsza zmiana robi jej kopię tutaj. */
import { teSame } from '@strzemie/edycja/slad';
import { create } from 'zustand';
import type { WiezUkladu } from '@strzemie/uklady';
import { kluczWiezi, STREFA_DOMYSLNA, symbole, type Ciecie, type Czestosc, type GdzieSila, type IdStrefy, type Kierunek, type KierunekNaLuku, type Luk, type Masa, type Miejsce, type Oznaczenia, type PlytaKolowa, type Przyczyna, type Punkt, type SkalaPostaci, type Symbole } from '@strzemie/metody';
import { naEkraniePowierzchnia, naEkranieStrop, naZmianeDokumentu, type BelkaAlboUklad } from '../stan/dokument.ts';
import { useHistoriaZadania, type HistoriaZadania } from '../stan/historia-zadania.ts';
import { BEZ_HISTORII, historiaZ, krokiW, type PolaHistorii } from '../stan/kroki.ts';
import { moje } from './moje.ts';
import { zapamietajOznaczenia, zapamietaneOznaczenia } from './pamiec-oznaczen.ts';
import { zadanieZeZrodla, type Zadanie, type Zrodlo } from './zadania.ts';
import type { PrzekrojBelki } from './KrokStref.tsx';
import { zadanieTarcz, type ZadanieTarcz } from './zadanie-tarcz.ts';
import type { UkladSil } from './WypadkowaUkladu.tsx';
import type { WykresMomentow } from './ZMomentow.tsx';

/** Kolejne metody z zajęć dopisuje się tutaj i w `METODY`. */
export type Metoda = 'wewnetrzne' | 'punkt' | 'sily' | 'przemieszczenia' | 'macierzowa' | 'nosnosc' | 'drgania' | 'statecznosc' | 'linie' | 'wzajemnosc' | 'ugiecie' | 'luk' | 'wypadkowa' | 'tarcze' | 'plytaKolowa' | 'masaPretow';
export type Przyczyny = Przyczyna | 'razem';

const BEZ_UKLADU = ['wypadkowa', 'tarcze', 'luk', 'plytaKolowa'] as const satisfies readonly Metoda[];

export type MetodaBezUkladu = (typeof BEZ_UKLADU)[number];

export type LiczbyMacierzy = 'przezSztywnosc' | 'wprost';

interface StanEkranu extends PolaHistorii<Zadanie | null> {
  zrodlo: Zrodlo;
  /** Zmieniona kopia. null = zadanie prosto ze źródła. */
  kopia: Zadanie | null;
  /** Belka albo konstrukcja, z której powstała kopia. Kopia i jej kroki cofania dotyczą tylko tej belki. */
  zBelki: BelkaAlboUklad | null;

  metoda: Metoda;
  przyczyny: Przyczyny;
  oznaczenia: Oznaczenia;
  /** Razy powiększenie dobrane do rysunku. */
  powiekszenie: number;

  /** null = miejsce, które rusza się najbardziej. */
  punkt: Punkt | null;
  kierunek: Kierunek | null;
  /** Siła jednostkowa na układzie podstawowym, czyli twierdzenie redukcyjne. */
  redukcja: boolean;
  ciecia: Ciecie[];

  /** Miejsce, w którym pręt jest przecięty, m od jego początku. null = tam, gdzie moment jest największy. */
  przekroj: { pret: string; x: number } | null;
  /** Pręty, na których x liczy się od drugiego końca. */
  odwrocone: string[];
  pretRittera: string | null;

  zdjete: WiezUkladu[];
  X: number[];
  /** Obroty i przesuwy blokad w metodzie przemieszczeń, rad i m. Inna długość niż liczba niewiadomych = blokady stoją w miejscu. */
  z: number[];
  /** Stan, którego wzory są rozpisane: numer niewiadomej albo „p”. */
  wybranyStan: string;

  /** Ujęcie macierzowe: numer wybranego pręta, wskazane pole macierzy i to, co już z nią zrobiono. */
  element: number | null;
  pole: readonly [number, number] | null;
  etap: 'calosc' | 'skreslona' | 'rozwiazana';
  redukcjaStatyczna: boolean;
  liczbyMacierzy: LiczbyMacierzy;

  /** Nośność graniczna: przeguby plastyczne i moment M_pl każdego pręta, kNm. Pręt bez wpisu ma `MPL`. */
  przeguby: Miejsce[];
  mpl: Readonly<Record<string, number>>;
  przekrojMpl: PrzekrojBelki | null;

  /** Drgania: masy, siła wymuszająca i postać, na którą patrzymy. null = wymuszenie. Puste masy = jedna tam, gdzie konstrukcja jest najbardziej podatna. */
  masy: Masa[];
  wymuszenie: { masa: GdzieSila; punkt: Punkt | null; kierunek: 'x' | 'y'; P: number; czestosc: Czestosc };
  postac: number | null;
  masyPretow: Readonly<Record<string, number>>;
  strefa: IdStrefy;
  skalaPostaci: SkalaPostaci;
  udzialKrytycznej: number;
  wzajemnosc: { dzialania: readonly [string | null, string | null]; punkty: readonly [{ pret: string; x: number } | null, { pret: string; x: number } | null] };
  linia: { szukana: string | null; przekroj: { pret: string; x: number } | null; tor: readonly string[] | null; sila: { pret: string; x: number } | null };

  ukladSil: UkladSil;
  ukladTarcz: ZadanieTarcz;
  plytaKolowa: PlytaKolowa;

  luk: Luk;
  szukaneNaLuku: KierunekNaLuku;

  ugiecie: { wykresM: WykresMomentow; znam: 'obciazenie' | 'linia' | 'momenty'; zapis: 'liczby' | 'litery'; metrowWL: number | null; miejsce: { pret: string; x: number } | null; wzor: string; L: number; x: number };

  /** Więź do kontroli kinematycznej. null = pierwsza, która się nadaje. */
  kontrola: string | null;
  /** Która para stanów jest rozpisana w kroku ze współczynnikami: „1,2” albo „1,P”. */
  para: string;

  nauka: boolean;
  odsloniete: number;
  otwarte: string[];
}

const NA_START = { punkt: null, kierunek: null, redukcja: false, ciecia: [], przekroj: null, odwrocone: [], pretRittera: null, zdjete: [], X: [], z: [], wybranyStan: '1', element: null, pole: null, etap: 'calosc', redukcjaStatyczna: true, liczbyMacierzy: 'przezSztywnosc', przeguby: [], mpl: {}, przekrojMpl: null, masy: [], wymuszenie: { masa: 0, punkt: null, kierunek: 'y', P: 2, czestosc: { wartosc: 300, jednostka: 'obr/min' } }, postac: 0, masyPretow: {}, udzialKrytycznej: 0.8, wzajemnosc: { dzialania: [null, null], punkty: [null, null] }, linia: { szukana: null, przekroj: null, tor: null, sila: null }, ukladTarcz: zadanieTarcz(0), plytaKolowa: { promienM: 3, promienOtworuM: 0, gruboscMm: 200, EGPa: 30, nu: 0.2, brzegi: { wewnetrzny: 'swobodny', zewnetrzny: 'podparty' }, qKNm2: 8, silaWSrodkuKN: 0, pierscien: { promienM: 1.5, pKNm: 0 }, momentyKNm: { wewnetrzny: 0, zewnetrzny: 0 } }, ukladSil: { sily: [{ xM: 0, yM: 3, PkN: 4, katStopnie: -45, grotWPunkcie: true }, { xM: 2, yM: 4, PkN: 3, katStopnie: -90, grotWPunkcie: true }, { xM: 4, yM: 3, PkN: 5, katStopnie: 210, grotWPunkcie: true }, { xM: 0.5, yM: 0.5, PkN: 2, katStopnie: 225, grotWPunkcie: false }], A: { xM: 2.5, yM: 1 } }, luk: { promienM: 4, katStopnie: 90, EI: 20_000, wolnyKoniec: 'zBoku', sily: { poziomoKN: 0, pionowoKN: 10, momentKNm: 0 }, podpartyNaKoncu: null }, szukaneNaLuku: 'pionowo', ugiecie: { wykresM: { punkty: [{ xM: 0, MkNm: 4 }, { xM: 2, MkNm: 10 }, { xM: 5, MkNm: 0 }], wygieciaKNm: [0, 0] }, znam: 'obciazenie', zapis: 'liczby', metrowWL: null, miejsce: null, wzor: '2x^4 - 12x^3 + 54x', L: 3, x: 1 }, kontrola: null, para: '1,1', odsloniete: 0, powiekszenie: 1 } satisfies Partial<StanEkranu>;

export const usePrzemieszczenia = create<StanEkranu>(() => ({
  ...BEZ_HISTORII, zrodlo: 'moja', kopia: null, zBelki: null,
  metoda: 'punkt', przyczyny: 'razem', strefa: STREFA_DOMYSLNA, skalaPostaci: 'pierwsza', oznaczenia: zapamietaneOznaczenia(), nauka: false, otwarte: ['mnozenie', 'podstawowy', 'skn', 'powiazania', 'mechanizmy', 'stopnie', 'przedzialy', 'metodaWezlow'],
  ...NA_START,
}));
export const ustaw = usePrzemieszczenia.setState;

export function zapamietaj(): () => void {
  const teraz = usePrzemieszczenia.getState();

  return () => ustaw(teraz);
}

export const useSymbole = (): Symbole => symbole(usePrzemieszczenia((s) => s.oznaczenia));

export function wybierzOznaczenia(oznaczenia: Oznaczenia): void {
  ustaw({ oznaczenia });
  zapamietajOznaczenia(oznaczenia);
}

export const otworzZadanie = (zrodlo: Zrodlo): void => ustaw({ ...BEZ_HISTORII, zrodlo, kopia: null, zBelki: null, przyczyny: 'razem', ...NA_START });
export const wybierzMetode = (metoda: Metoda): void => ustaw({ metoda, odsloniete: 0, ciecia: [], kontrola: null, para: '1,1' });

const kroki = krokiW(usePrzemieszczenia, (s) => historiaZ(s.kopia, s), ({ teraz, ...h }) => ({ kopia: teraz, ...h }));

type SkadKopia = Pick<StanEkranu, 'zrodlo' | 'kopia' | 'zBelki'>;

const zTejBelki = ({ zrodlo, zBelki }: SkadKopia, belka: BelkaAlboUklad): boolean => zrodlo !== 'moja' || zBelki === belka;

export const kopiaZ = (s: SkadKopia, belka: BelkaAlboUklad): Zadanie | null => (zTejBelki(s, belka) ? s.kopia : null);

export function zmienZadanie(zmiana: (z: Zadanie) => Zadanie, gest?: string): void {
  const s = usePrzemieszczenia.getState();
  const belka = moje();
  const zeZrodla = zadanieZeZrodla(s.zrodlo, belka);

  if (!zTejBelki(s, belka)) ustaw({ ...BEZ_HISTORII, kopia: null, zBelki: belka });

  kroki.zmien((kopia) => {
    const nowe = zmiana(kopia ?? zeZrodla);

    return teSame(nowe, zeZrodla) ? null : nowe;
  }, gest);
}

export const przywrocZadanie = (): void => kroki.zmien(() => null);

export const zakonczZmiane = (): void => kroki.zakoncz();

const STOS = { cofnij: 'przeszlosc', ponow: 'przyszlosc' } as const;

const metodyBezUkladu = new Set<Metoda>(BEZ_UKLADU);

const widacUklad = ({ metoda, ugiecie }: Pick<StanEkranu, 'metoda' | 'ugiecie'>): boolean => !metodyBezUkladu.has(metoda) && (metoda !== 'ugiecie' || ugiecie.znam === 'obciazenie');

const mozna: HistoriaZadania['mozna'] = (kierunek) => {
  const s = usePrzemieszczenia.getState();

  return widacUklad(s) && zTejBelki(s, moje()) && s[STOS[kierunek]].length > 0;
};

useHistoriaZadania.setState({
  mozna,
  widacDokument: () => {
    const s = usePrzemieszczenia.getState();

    return s.zrodlo === 'moja' && widacUklad(s) && !naEkranieStrop() && !naEkraniePowierzchnia();
  },
  krok: (kierunek) => {
    const jest = mozna(kierunek);

    if (jest) kroki[kierunek]();

    return jest;
  },
  naZmiane: (f) => {
    const koniec = [usePrzemieszczenia.subscribe(f), naZmianeDokumentu(f)];

    return () => koniec.forEach((k) => k());
  },
});

/** Klik w więź zdejmuje ją, a drugi klik wstawia z powrotem. */
export function przelaczWiez(w: WiezUkladu): void {
  ustaw((s) => {
    const i = s.zdjete.findIndex((q) => kluczWiezi(q) === kluczWiezi(w));
    return i >= 0
      ? { zdjete: s.zdjete.filter((_, k) => k !== i), X: s.X.filter((_, k) => k !== i), kontrola: null, para: '1,1' }
      : { zdjete: [...s.zdjete, w], X: [...s.X, 0], kontrola: null, para: '1,1' };
  });
}
export const wybierzPodstawowy = (zdjete: readonly WiezUkladu[]): void => ustaw({ zdjete: [...zdjete], X: zdjete.map(() => 0), kontrola: null, para: '1,1' });
