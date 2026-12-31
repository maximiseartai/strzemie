/** Spis widoków. Zakładki powstają z tej listy, więc nowy widok dopisuje się tylko tutaj, a stronę także w menu nagłówka. */
import { createElement, lazy, useState, type ComponentType } from 'react';
import { Bot, Box, Calculator, FileInput, FileOutput, HardHat, MessageCircleQuestionMark, Rotate3d, Search, Target, Weight, Zap } from 'lucide-react';
import { jestSamaBelkaStalowa, pretStalowyNaEkranie, slupNaEkranie, stopaNaEkranie, useUklad } from '../stan/uklad.ts';
import type { Strona, WidokBelki } from '../stan/widok.ts';
import { ZnakGruntu, ZnakKlockow, ZnakPodpor, ZnakPretow, ZnakProby, ZnakPrzemieszczenia, ZnakRoznicy, ZnakRzutu, ZnakWykresow, ZnakZadania, type Znak } from '../ui/znaki.tsx';

interface Wpis<T extends string> {
  id: T;
  nazwa: string;
  znak: Znak;
  Widok: ComponentType;
  /** Moduł jeszcze nic nie rysuje, więc nie ma do niego wejścia. Po zbudowaniu widoku usuń to pole. */
  pusty?: true;
  zaczynaPytaniem?: true;
}

type Wczytaj = () => Promise<{ default: ComponentType }>;
const wczytania: (() => Promise<unknown>)[] = [() => import('../notka/index.tsx'), () => import('../opis/index.tsx'), () => import('../opis/rama/index.tsx'), () => import('../opis/powierzchnia/index.tsx'), () => import('../uniesie/Belka.tsx')];

/** React trzyma napis o wczytywaniu co najmniej 300 ms, także dla kodu, który już jest. Pobrany widok omija więc `lazy` i otwiera się od razu. */
function widok(wczytaj: Wczytaj): ComponentType {
  let pobrany: ComponentType | null = null;
  const pobierz: Wczytaj = async () => {
    const modul = await wczytaj();
    pobrany = modul.default;
    return modul;
  };
  wczytania.push(pobierz);
  const Czekajacy = lazy(pobierz);
  return function Widok() {
    // Raz wybrany zostaje do zamknięcia. Podmiana w trakcie wyzerowałaby to, co ktoś w nim otworzył.
    const [Tresc] = useState<ComponentType>(() => pobrany ?? Czekajacy);
    return createElement(Tresc);
  };
}

/** Zakładka „Widok” prawego paska. Zna kierunki kamery, więc jej kod przychodzi razem z bryłą. */
export const WidokBryly = widok(() => import('../scena/Widok.tsx'));

// Program działa dalej, gdy serwer się zatrzyma, a widok, którego kodu wtedy brakuje, zamieniłby całą stronę w pustą. Dlatego po starcie pobieramy wszystkie.
// Najpierw bryła, na którą ktoś właśnie patrzy: na wolnym łączu reszta zabierałaby jej kilka sekund.
async function wczytajReszte(): Promise<void> {
  await import('../scena/index.tsx').catch(() => undefined);

  for (const wczytaj of wczytania) wczytaj().catch(() => undefined);
}

if ('window' in globalThis) window.addEventListener('load', () => void wczytajReszte(), { once: true });

/** Zakładki belki. Bryłę wstawia układ, bo musi wiedzieć, co ją zasłania. */
export const WIDOKI: readonly Wpis<Exclude<WidokBelki, '3d'>>[] = [
  { id: 'wykresy', nazwa: 'Wykresy', znak: ZnakWykresow, Widok: widok(() => import('./WidokWykresow.tsx')) },
  { id: 'proba', nazwa: 'Próba', znak: ZnakProby, Widok: widok(() => import('../proba/index.tsx')) },
  { id: 'obliczenia', nazwa: 'Obliczenia', znak: Calculator, Widok: widok(() => import('../obliczenia/index.tsx')) },
];

/** Zakładki na górze, w tej kolejności działają ⌥1 do ⌥4. */
export const ZAKLADKI: readonly { id: WidokBelki; nazwa: string; znak: Znak }[] = [{ id: '3d', nazwa: '3D', znak: Box }, ...WIDOKI.filter((w) => !w.pusty)];

/** Konstrukcja z prętów ma tylko te z nich. Pozostałe wracają, gdy jej pręt jest otwarty jak belka. */
const ZAKLADKI_KONSTRUKCJI: readonly WidokBelki[] = ['3d', 'wykresy'];
/** Rama z obwiednią ma też obliczenia: zestawienia sił, z których otwiera się rygle, słupy i stopy. */
const ZAKLADKI_OBWIEDNI: readonly WidokBelki[] = ['3d', 'wykresy', 'obliczenia'];
/** Stopa ma też własne obliczenia. Próby do zniszczenia nie ma, bo program nie wie, jak pęka stopa. */
const ZAKLADKI_STOPY: readonly WidokBelki[] = ['3d', 'wykresy', 'obliczenia'];

const ZAKLADKI_BELKI_STALOWEJ: readonly WidokBelki[] = ['3d', 'obliczenia'];

const ZAKLADKI_PRETA_STALOWEGO: readonly WidokBelki[] = ['obliczenia'];

/** Zakładki tego, co jest otwarte z dokumentu układu. Słup ma wszystkie cztery, tak jak belka. */
export function zakladkiKonstrukcji(): readonly WidokBelki[] {
  const stan = useUklad.getState();
  if (slupNaEkranie(stan) !== null) return ZAKLADKI.map((z) => z.id);
  if (stopaNaEkranie(stan) !== null) return ZAKLADKI_STOPY;

  if (pretStalowyNaEkranie(stan) !== null) return ZAKLADKI_PRETA_STALOWEGO;

  if (stan.uklad && jestSamaBelkaStalowa(stan.uklad)) return ZAKLADKI_BELKI_STALOWEJ;

  return stan.uklad?.obwiednia ? ZAKLADKI_OBWIEDNI : ZAKLADKI_KONSTRUKCJI;
}

/** Strop zaczyna się od rzutu. Jego obliczenia to zestawienie sił na stykach, a nie warunki jednej belki. */
const ZAKLADKI_STROPU: typeof ZAKLADKI = [
  { id: 'rzut', nazwa: 'Rzut', znak: ZnakRzutu }, { id: '3d', nazwa: '3D', znak: Box }, { id: 'obliczenia', nazwa: 'Obliczenia', znak: Calculator },
];
/** Próby do zniszczenia ściana i płyta nie mają, bo silnik liczy je bez rys. */
const ZAKLADKI_POWIERZCHNI: readonly WidokBelki[] = ['3d', 'wykresy', 'obliczenia'];
/** Zakładki tego, co jest na ekranie. */
export function zakladkiNaEkranie(co: 'belka' | 'konstrukcja' | 'strop' | 'powierzchnia'): typeof ZAKLADKI {
  if (co === 'strop') return ZAKLADKI_STROPU;
  if (co === 'belka') return ZAKLADKI;
  const tylko = co === 'powierzchnia' ? ZAKLADKI_POWIERZCHNI : zakladkiKonstrukcji();
  return ZAKLADKI.filter((z) => tylko.includes(z.id));
}

export const EkranPowierzchni = widok(() => import('../powierzchnia/index.tsx'));
export const EkranStropu = widok(() => import('../teczka/index.tsx'));
/** Rysunek konstrukcji i pytanie, od którego zaczyna się nową. Mają wspólny kod, którego sama belka nie potrzebuje. */
export const EkranKonstrukcji = widok(() => import('../uklad/index.tsx'));
export const EkranStopy = widok(() => import('../stopa/index.tsx'));

export const EkranStali = widok(() => import('../stal/index.tsx'));

export const EkranStartowy = widok(() => import('../uklad/Start.tsx'));
export const EkranSlupa = widok(() => import('../slup/index.tsx'));
export const WIDOKI_SLUPA: Readonly<Record<Exclude<WidokBelki, '3d' | 'rzut' | 'klimat'>, ComponentType>> = {
  wykresy: widok(() => import('../slup/Wykresy.tsx')), proba: widok(() => import('../slup/Proba.tsx')), obliczenia: widok(() => import('../slup/Obliczenia.tsx')),
};

/** Strony, które otwiera przycisk albo menu. Nazwa i powrót do belki stoją na początku lewego paska. */
export const STRONY: readonly Wpis<Exclude<Strona, 'belka' | 'nowa'>>[] = [
  { id: 'uniesie', nazwa: 'Ile jeszcze uniesie', znak: Weight, Widok: widok(() => import('../uniesie/index.tsx')) },
  { id: 'pomylka', nazwa: 'Błąd na budowie', zaczynaPytaniem: true, znak: HardHat, Widok: widok(() => import('../pomylka/index.tsx')) },
  { id: 'znajdz', nazwa: 'Znajdź belkę', znak: Search, Widok: widok(() => import('../znajdz/index.tsx')) },
  { id: 'prety', nazwa: 'Rozrysowanie prętów', znak: ZnakPretow, Widok: widok(() => import('../prety/index.tsx')) },
  { id: 'klocki', nazwa: 'Dowolny przekrój', znak: ZnakKlockow, Widok: widok(() => import('../klocki/index.tsx')) },
  { id: 'zadania', nazwa: 'Zadanie dla studentów', znak: ZnakZadania, Widok: widok(() => import('../zadania/index.tsx')) },
  { id: 'roznica', nazwa: 'Porównaj z innym wynikiem', znak: ZnakRoznicy, Widok: widok(() => import('../roznica/index.tsx')) },
  { id: 'robot', nazwa: 'Otwórz z Robota albo SAF', znak: FileInput, Widok: widok(() => import('../roznica/Robot.tsx')) },
  { id: 'wymiana', nazwa: 'Zabierz do Robota', znak: FileOutput, Widok: widok(() => import('../wymiana/index.tsx')) },
  { id: 'obrona', nazwa: 'Przed obroną', znak: MessageCircleQuestionMark, Widok: widok(() => import('../obrona/index.tsx')) },
  { id: 'podciag', nazwa: 'Żebro na podciągu', znak: ZnakPodpor, Widok: widok(() => import('../roznica/Podciag.tsx')) },
  { id: 'przemieszczenia', nazwa: 'Mechanika budowli', znak: ZnakPrzemieszczenia, Widok: widok(() => import('../przemieszczenia/index.tsx')) },
  { id: 'tensor', nazwa: 'Stan naprężenia', znak: Rotate3d, Widok: widok(() => import('../tensor/index.tsx')) },
  { id: 'nacisk', nazwa: 'Nacisk na grunt', znak: ZnakGruntu, Widok: widok(() => import('../nacisk/index.tsx')) },
  { id: 'sprawdzenie', nazwa: 'Dokładność programu', znak: Target, Widok: widok(() => import('../sprawdzenie/index.tsx')) },
  { id: 'agent', nazwa: 'Agent', znak: Bot, Widok: widok(() => import('../agent/index.tsx')) },
  { id: 'algorytm', nazwa: 'Szybki algorytm', znak: Zap, Widok: widok(() => import('../algorytm/index.tsx')) },
];
