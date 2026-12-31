/**
 * Sprawdzenia elementów i ich stan. Siły całego stropu liczą się przy każdym ruchu, a sprawdzenia trwają kilkadziesiąt razy dłużej, więc
 * powtarza się je tylko tam, gdzie zmienił się dokument elementu albo siła, którą dostaje.
 */
import { analizuj, analizujPlyte, geometriaPrzekroju, oparcieWProjekcie, type KlasaTablicy, type Obciazenie, type Projekt, type Sprawdzenie, type Uwaga, type WynikAnalizy, type WynikPlyty } from '@strzemie/silnik';
import { ID_SLUPA, ID_STOPY, policzSlupUkladu, policzStopeUkladu, type StopaUkladu, type WynikSlupaUkladu } from '@strzemie/uklady';
import { zapisPlyty, zPretamiPlyty } from './nad-zebrem.ts';
import { materialyStropu, slupNad, ukladSlupa, ukladStopy } from './na-uklad.ts';
import { CIEZAR_BEZ_PLYTY } from './odpowiedz.ts';
import { belkaZOdpornoscia, plytaZOdpornoscia } from './odpornosc.ts';
import { policzSily, skrajneStyku, type Sily, type SilySztuki } from './sily.ts';
import { zestawySil } from './slup.ts';
import { ileSztuk, nazwaElementu, type Element, type Polaczenie, type Teczka } from './schemat.ts';
import { cyframiZKropka } from '@strzemie/silnik/zapis';

const ZE_STYKU = 'styk-';

/** Czy to obciążenie przyszło z innego elementu. Na ekranie jest do oglądania, a nie do zmiany. */
export const czyZeStyku = ({ id }: Pick<Obciazenie, 'id'>): boolean => id.startsWith(ZE_STYKU);

export const unoszace = (dzialanie: Obciazenie['dzialanie']): string => `${dzialanie}-min`;

export const idZeStyku = ({ id }: Pick<Polaczenie, 'id'>, co: string): string => `${ZE_STYKU}${id}-${co}`;

/** Wszystko, co teczka dokłada do belki: siły ze styków i ciężar policzony bez płyty. W dokumencie elementu tego nie ma. */
export const zeStropu = (o: Pick<Obciazenie, 'id'>): boolean => czyZeStyku(o) || o.id === CIEZAR_BEZ_PLYTY;

/** Żebro nad słupem oddaje siłę wprost jemu, a nie podciągowi. */
const nadPodpora = (projekt: Projekt, x: number | undefined): boolean => x !== undefined && projekt.belka.podpory.some((p) => {
  const { krawedzie_m: [lewa, prawa] } = oparcieWProjekcie(projekt, p);

  return x >= lewa - 1e-9 && x <= prawa + 1e-9;
});

/**
 * Projekt belki razem z siłami, które dostaje jedna jej sztuka. Tak belka otwiera się na ekranie i taka idzie do sprawdzeń.
 * Stałe i każda kategoria zmiennych są osobnymi obciążeniami, a przęsła i współczynniki dobiera silnik.
 *
 * Żebro nie leży na podciągu, tylko dochodzi do niego z boku, więc jego reakcję muszą podnieść strzemiona, 9.2.5. Silnik liczy to dla sił, które
 * działają od dołu.
 *
 * Przy składaniu `uklad` belka dostaje też najmniejszą wartość, gdy ta ją unosi. Obie są skrajne z osobna, więc wynik jest po bezpiecznej stronie.
 */
export function projektZSilami(teczka: Teczka, sily: SilySztuki): Projekt | null {
  if (sily.sztuka.element.rodzaj !== 'belka') return null;
  const { skladanie } = teczka.ustawienia;
  const podstawa = sily.dokument as Projekt;
  const L = podstawa.belka.dlugosc;

  const zeStykow = sily.dostaje.flatMap(({ polaczenie, sila }): Obciazenie[] => {
    const skad = nazwaElementu(teczka.elementy.find((e) => e.id === polaczenie.z.element)!).slice(0, 50);

    const obciazenie = (co: string, opis: string, dzialanie: Obciazenie['dzialanie'], v: number): Obciazenie => {
      const wspolne = { id: idZeStyku(polaczenie, co), nazwa: `${skad}, ${opis}`, dzialanie, mimosrod: 0 };

      return polaczenie.do.x === undefined ? { ...wspolne, rodzaj: 'liniowe', x1: 0, x2: L, q1: v, q2: v } : { ...wspolne, rodzaj: 'sila', x: polaczenie.do.x, P: v, ...(zBoku && { poziom: 'dolna_polka', szerokoscZebra_mm: geometriaPrzekroju(zBoku).bw }) };
    };

    const zrodlo = teczka.elementy.find((e) => e.id === polaczenie.z.element)!;
    const zBoku = zrodlo.rodzaj === 'belka' && !nadPodpora(podstawa, polaczenie.do.x) ? zrodlo.projekt.przekroj : null;
    const { stale, zmienne } = skrajneStyku(sila[skladanie]);

    return [
      obciazenie('G', 'stałe', 'G', stale),
      ...zmienne.flatMap(({ dzialanie, max, min }) => [
        ...(max > 0 ? [obciazenie(dzialanie, 'zmienne', dzialanie, max)] : []),
        ...(skladanie === 'uklad' && min < -1e-9 ? [obciazenie(unoszace(dzialanie), 'zmienne, unosi', dzialanie, min)] : []),
      ]),
    ];
  });

  return belkaZOdpornoscia(teczka, { ...podstawa, zbrojenie: zPretamiPlyty(teczka, sily, podstawa.zbrojenie), obciazenia: [...podstawa.obciazenia, ...zeStykow] });
}

/** Jedna wersja sił elementu. Sztuki, które dostają to samo, liczą się raz. */
export interface WynikSztuk {
  nry: number[];
  wytezenie: number;
  /** Najgorsze sprawdzenie. null = nie ma żadnego, które dotyczy tego elementu. */
  decyduje: Sprawdzenie | null;
  /** Dlaczego nie ma wyniku. */
  blad?: string;
}

export type WynikElementu = {
  /** Z czego powstał wynik. Po tym poznajemy, czy jest jeszcze ważny. */
  wejscie: Wejscie;
  /** Która z wersji jest najgorsza. */
  miarodajny: number;
} & (
  | { rodzaj: 'plyta'; wersje: (WynikSztuk & { wynik: WynikPlyty })[] }
  | { rodzaj: 'belka'; wersje: (WynikSztuk & { projekt: Projekt; wynik: WynikAnalizy })[] }
  /** null = nie ma jeszcze prętów albo nic na nich nie stoi. */
  | { rodzaj: 'slup'; wersje: (WynikSztuk & { wynik: WynikSlupaUkladu | null })[] }
  | { rodzaj: 'stopa'; wersje: (WynikSztuk & { wynik: StopaUkladu | null })[] }
);

/** Tyle wyniku wystarcza, żeby powiedzieć, w jakim stanie jest element. Ekran trzyma tylko to, bo pełny wynik ma megabajty tablic. */
export type SkrotWyniku = Pick<WynikElementu, 'rodzaj' | 'wejscie' | 'miarodajny'> & { wersje: WynikSztuk[] };

/** Dokument elementu i siły każdej różnej sztuki. */
export interface Wejscie {
  dokument: SilySztuki['dokument'];
  skladanie: Teczka['ustawienia']['skladanie'];
  odpornosc: KlasaTablicy | null;
  sily: { nry: number[]; liczby: string }[];
}

const sztukiElementu = (sily: Extract<Sily, { ok: true }>, element: Element): SilySztuki[] =>
  Array.from({ length: ileSztuk(element) }, (_, nr) => sily.sztuki.get(`${element.id}#${nr}`)!);

/** Siły zapisane tak, żeby te same dały ten sam tekst. Dziewięć cyfr wystarcza, a nie rozróżnia zaokrągleń. */
const zapis = (v: number): string => (Math.abs(v) < 1e-9 ? '0' : cyframiZKropka(v, 9));

function wejscie(teczka: Teczka, sily: Extract<Sily, { ok: true }>, element: Element): Wejscie {
  const { skladanie } = teczka.ustawienia;
  const wersje = new Map<string, number[]>();

  // Beton stropu, słup nad stopą i pręty płyty nad żebrem też wchodzą do rachunku, a żadna siła nie musi się od nich zmienić.
  const zReszty = (s: SilySztuki): string => {
    if (element.rodzaj === 'belka') return zapisPlyty(teczka, s);

    if (element.rodzaj === 'plyta') return '';
    const { beton, stalPodluzna, kruszywo } = materialyStropu(teczka);

    return JSON.stringify([beton, stalPodluzna, kruszywo, element.rodzaj === 'stopa' ? slupNad(teczka, s)?.przekroj : null]);
  };

  for (const s of sztukiElementu(sily, element)) {
    // Słup i stopa potrzebują układów, a nie skrajnych wartości, więc porównujemy wszystkie pola.
    const liczby = s.dostaje.map(({ polaczenie, sila }) => {
      const wszystkie = (q: (typeof sila)['uklad']) => [q.stale, ...q.pola.values()].map(({ R, M, H }) => `${zapis(R)},${zapis(M)},${zapis(H)}`).join(';');
      const { stale, zmienne } = skrajneStyku(sila[skladanie]);

      return `${polaczenie.do.x ?? ''}@${element.rodzaj === 'belka' ? `${zapis(stale)};${zmienne.map((q) => `${q.dzialanie}${zapis(q.max)}/${zapis(q.min)}`).join(';')}` : `${wszystkie(sila.zajecia)}|${wszystkie(sila.uklad)}`}`;
    }).join('&') + zReszty(s);

    wersje.set(liczby, [...(wersje.get(liczby) ?? []), s.sztuka.nr]);
  }

  return { dokument: sily.sztuki.get(`${element.id}#0`)!.dokument, skladanie, odpornosc: teczka.ustawienia.odpornosc ?? null, sily: [...wersje].map(([liczby, nry]) => ({ nry, liczby })) };
}

export function wejscieElementu(teczka: Teczka, sily: Sily, id: string): Wejscie | null {
  const element = teczka.elementy.find((e) => e.id === id);

  return sily.ok && element && !sily.nieliczone.has(id) ? wejscie(teczka, sily, element) : null;
}

export const teSameWejscia = (a: Wejscie, b: Wejscie): boolean => a.dokument === b.dokument && a.skladanie === b.skladanie && a.odpornosc === b.odpornosc && a.sily.length === b.sily.length
  && a.sily.every((s, i) => s.liczby === b.sily[i]!.liczby && s.nry.length === b.sily[i]!.nry.length && s.nry.every((n, k) => n === b.sily[i]!.nry[k]));

const NIC = { wytezenie: 0, decyduje: null } as const;

type Ocena = Omit<WynikSztuk, 'nry'>;

const nieDaSie = (uwagi: readonly Uwaga[]): Ocena => {
  const tresc = uwagi.find((u) => u.poziom === 'blad')?.tresc;

  return { wytezenie: Infinity, decyduje: null, ...(tresc && { blad: tresc }) };
};

function najgorsze(sprawdzenia: readonly Sprawdzenie[]): Ocena {
  // Pytanie do użytkownika to nie przekroczenie, choć liczba bywa większa od jedności.
  const liczace = sprawdzenia.filter((s) => s.status !== 'nieDotyczy' && !s.przyjete);
  // Spełniony przepis konstrukcyjny, na przykład otulina, ma zawsze około 100% i jest taki sam w każdej sztuce. Gdyby się liczył, za najgorsze
  // żebro uchodziłoby pierwsze z brzegu, a nie to, które niesie najwięcej.
  const zZapasem = liczace.filter((s) => s.grupa !== 'konstrukcja' || s.wytezenie > 1);

  return (zZapasem.length > 0 ? zZapasem : liczace).reduce<Ocena>((naj, s) => (naj.decyduje === null || s.wytezenie > naj.wytezenie ? { wytezenie: s.wytezenie, decyduje: s } : naj), NIC);
}

const ocenaBelki = (w: WynikAnalizy | WynikPlyty): Ocena => (w.ok ? najgorsze(w.analiza.sprawdzenia) : nieDaSie(w.uwagi));

const ocenaUkladu = (w: WynikSlupaUkladu | StopaUkladu): Ocena => (w.ok ? najgorsze(w.wynik.sprawdzenia) : nieDaSie(w.uwagi));

/** Słup i stopa, w których nikt nie dobrał jeszcze prętów. Siły są gotowe, a o nośności nie da się nic powiedzieć. */
export const bezPretow = (e: Element): boolean => (e.rodzaj === 'slup' && !e.slup.zbrojenie) || (e.rodzaj === 'stopa' && !e.stopa.zbrojenie);

/** Pełne sprawdzenie jednego elementu, w każdej z sił, które dostają jego sztuki. null = elementu nie da się policzyć, bo nie ma sił. */
export function sprawdzElement(teczka: Teczka, sily: Sily, id: string): WynikElementu | null {
  const element = teczka.elementy.find((e) => e.id === id);

  if (!element || !sily.ok || sily.nieliczone.has(id)) return null;
  const w = wejscie(teczka, sily, element);
  const pierwsza = (nry: number[]) => sily.sztuki.get(`${id}#${nry[0]}`)!;
  const naj = (wersje: WynikSztuk[]) => wersje.reduce((n, v, i) => (v.wytezenie > wersje[n]!.wytezenie ? i : n), 0);

  switch (element.rodzaj) {
    case 'plyta': {
      const wynik = analizujPlyte(plytaZOdpornoscia(teczka, element.plyta));

      return { rodzaj: 'plyta', wejscie: w, miarodajny: 0, wersje: [{ nry: Array.from({ length: ileSztuk(element) }, (_, i) => i), wynik, ...ocenaBelki(wynik) }] };
    }

    case 'belka': {
      const wersje = w.sily.map(({ nry }) => {
        const projekt = projektZSilami(teczka, pierwsza(nry))!;
        const wynik = analizuj(projekt);

        return { nry, projekt, wynik, ...ocenaBelki(wynik) };
      });

      return { rodzaj: 'belka', wejscie: w, miarodajny: naj(wersje), wersje };
    }

    case 'slup':
    case 'stopa': {
      const { parametry } = element.rodzaj === 'slup' ? element.slup : element.stopa;
      // Bez prętów o tym, którą sztukę pokazać, decyduje sama siła. Z prętami siła rozstrzyga remis.
      const N = w.sily.map(({ nry }) => zestawySil(pierwsza(nry).przekroje!, teczka.ustawienia.skladanie, parametry)[0]!.Ndol);
      const miarodajny = (wersje: WynikSztuk[]) => wersje.reduce((n, v, i) => (v.wytezenie > wersje[n]!.wytezenie + 1e-9 || (v.wytezenie > wersje[n]!.wytezenie - 1e-9 && N[i]! > N[n]! * (1 + 1e-6)) ? i : n), 0);
      const liczy = !bezPretow(element) && (element.rodzaj === 'slup' || pierwsza([0]).dostaje.length > 0);

      if (element.rodzaj === 'slup') {
        const wersje = w.sily.map(({ nry }) => {
          const wynik = liczy ? policzSlupUkladu(ukladSlupa(teczka, pierwsza(nry)), ID_SLUPA) : null;

          return { nry, wynik, ...(wynik ? ocenaUkladu(wynik) : NIC) };
        });

        return { rodzaj: 'slup', wejscie: w, miarodajny: miarodajny(wersje), wersje };
      }

      const wersje = w.sily.map(({ nry }) => {
        const wynik = liczy ? policzStopeUkladu(ukladStopy(teczka, pierwsza(nry)), ID_STOPY) : null;

        return { nry, wynik, ...(wynik ? ocenaUkladu(wynik) : NIC) };
      });

      return { rodzaj: 'stopa', wejscie: w, miarodajny: miarodajny(wersje), wersje };
    }

    default: return element satisfies never;
  }
}

export type StanElementu = 'policzony' | 'przekroczony' | 'nieaktualny' | 'bezPretow';

export type Sprawdzone = ReadonlyMap<string, SkrotWyniku>;

/** Stan elementu na liście i jedno zdanie, skąd się wziął. */
export function stanElementu(teczka: Teczka, sily: Sily, sprawdzone: Sprawdzone, id: string): { stan: StanElementu; powod: string } {
  if (!sily.ok) return { stan: sily.petla.includes(id) ? 'przekroczony' : 'nieaktualny', powod: sily.uwagi.find((u) => u.poziom === 'blad')!.tresc };
  const brak = sily.nieliczone.get(id);

  if (brak) return { stan: brak.zrodlo ? 'przekroczony' : 'nieaktualny', powod: brak.powod };
  const element = teczka.elementy.find((e) => e.id === id)!;

  if (bezPretow(element)) return { stan: 'bezPretow', powod: 'Dobierz pręty, a program sprawdzi, czy wytrzyma.' };
  const w = sprawdzone.get(id);

  if (!w) return { stan: 'nieaktualny', powod: 'Jeszcze niesprawdzony.' };
  const teraz = wejscie(teczka, sily, element);

  if (!teSameWejscia(w.wejscie, teraz)) return { stan: 'nieaktualny', powod: w.wejscie.dokument !== teraz.dokument ? 'Zmienił się sam element.' : w.wejscie.odpornosc !== teraz.odpornosc ? 'Zmieniła się odporność ogniowa.' : 'Zmieniły się siły, które dostaje.' };
  const { decyduje, wytezenie, blad } = w.wersje[w.miarodajny]!;

  return wytezenie > 1 ? { stan: 'przekroczony', powod: decyduje?.opis ?? blad ?? 'Tego elementu nie da się policzyć.' } : { stan: 'policzony', powod: decyduje?.opis ?? 'Nic nie obciąża tego elementu.' };
}

/** Elementy do sprawdzenia od nowa, od góry stropu w dół. */
export function doSprawdzenia(teczka: Teczka, sily: Sily, sprawdzone: Sprawdzone): string[] {
  if (!sily.ok) return [];
  const kolejnosc = [...new Set([...sily.sztuki.values()].map((s) => s.sztuka.element.id))];

  return kolejnosc.filter((id) => {
    const w = sprawdzone.get(id);

    return !sily.nieliczone.has(id) && (!w || !teSameWejscia(w.wejscie, wejscie(teczka, sily, teczka.elementy.find((e) => e.id === id)!)));
  });
}

export interface PoliczonyStrop {
  teczka: Teczka;
  sily: Sily;
  sprawdzone: ReadonlyMap<string, WynikElementu>;
  /** Co naprawdę liczyło się od nowa. */
  przeliczone: string[];
}

/** Cały strop naraz. Ekran woli `policzSily` od razu, a `sprawdzElement` po jednym, w wolnej chwili. */
export function przelicz(teczka: Teczka, poprzedni?: PoliczonyStrop): PoliczonyStrop {
  const sily = policzSily(teczka);
  const sprawdzone = new Map(poprzedni?.sprawdzone);

  for (const id of sprawdzone.keys()) if (!teczka.elementy.some((e) => e.id === id)) sprawdzone.delete(id);
  const przeliczone = doSprawdzenia(teczka, sily, sprawdzone);

  for (const id of przeliczone) sprawdzone.set(id, sprawdzElement(teczka, sily, id)!);

  return { teczka, sily, sprawdzone, przeliczone };
}
