/**
 * Ile jeszcze uniesie belka: największe dodatkowe obciążenie, przy którym spełnia wszystkie wybrane warunki.
 *
 * Wynik to pierwsze przekroczenie, licząc od zera, więc każde mniejsze obciążenie też jest dopuszczalne. Wytężenie rośnie
 * zwykle gładko, ale potrafi skoczyć: gdy beton pęka albo gdy pręty przestają być na tyle zakotwione, żeby siłę przy podporze
 * wolno było zmniejszyć. Dlatego najpierw przechodzimy cały zakres małymi krokami, a dopiero potem zawężamy pierwszy krok,
 * w którym belka przestaje spełniać warunki. Podana wartość jest zawsze policzona, nigdy interpolowana.
 *
 * Pożar włączony w projekcie z wymaganą klasą R jest jednym z warunków nośności.
 */
import { elementSprawdzenia, type Element } from './dobor/elementy.ts';
import { ocenBelke, przekroczone, type Ocena as OcenaBelki } from './dobor/ocena.ts';
import { TABELA_ODDZIALYWAN } from './dane/oddzialywania.ts';
import { betonZeSredniej, type Beton } from './materialy.ts';
import { zbudujModel, type Model } from './model.ts';
import type { GatunekStali, IdOddzialywania, Obciazenie, Projekt } from './schemat.ts';
import { pl } from './sgn/wspolne.ts';
import { dlugoscZaLicem } from './sgn/zakotwienie-podpory.ts';
import { przypadkiPodstawowe, type Przypadek } from './statyka/belka.ts';
import type { Sprawdzenie, Tablica } from './wyniki.ts';

// --- Pytanie ---

export type KategoriaUzytkowa = Extract<IdOddzialywania, 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'Gp' | 'H'>;

/** Odcinek belki, na którym leży obciążenie, m. Brak = cała belka. */
interface NaOdcinku {
  odX?: number;
  doX?: number;
}

export type DodatkoweObciazenie = (
  /** Pytanie o kN/m. */
  | ({ rodzaj: 'liniowe' } & NaOdcinku)
  /** Pytanie o kN/m² i kg/m² stropu albo balkonu. `szerokosc` to pas, z którego belka zbiera obciążenie, m. */
  | ({ rodzaj: 'powierzchniowe'; szerokosc: number } & NaOdcinku)
  /** Pytanie o kN w miejscu `x`, m. */
  | { rodzaj: 'sila'; x: number }
) & {
  /** Przesunięcie od osi belki, mm, np. balkon z jednej strony. Brak = 0. */
  mimosrod?: number;
};

/**
 * Skąd obciążenie się bierze. Od tego zależą współczynniki.
 * `sprzet` stoi stale, np. magazyn energii albo panele, ale można go wymienić na cięższy, przestawić i zabrać. Liczymy go więc jak
 * składowanie (kategoria E): γ = 1,5, prawie całość działa latami, a część przęseł może być pusta.
 */
export type Pochodzenie =
  | { rodzaj: 'stale' }
  /** Brak kategorii = ta, którą ma już projekt, a gdy żadnej nie ma, A. */
  | { rodzaj: 'uzytkowe'; kategoria?: KategoriaUzytkowa }
  | { rodzaj: 'sprzet' };

export interface Pytanie {
  obciazenie: DodatkoweObciazenie;
  pochodzenie: Pochodzenie;
  /** Czy belka ma się tylko nie zniszczyć, czy także nie wygiąć i nie popękać za bardzo. */
  warunki: 'nosnosc' | 'nosnoscIUzytkowalnosc';
}

/** Wytrzymałość walcowa betonu z odwiertów, MPa. Zastępuje klasę z projektu. */
export type BetonZBadan = { srednia: number } | { charakterystyczna: number };

// --- Odpowiedź ---

export interface Przyczyna {
  sprawdzenie: Sprawdzenie;
  element: Element;
}

export interface Uniesie {
  rodzaj: 'uniesie';
  /** Bez współczynników bezpieczeństwa, tak jak wpisuje się je do projektu. */
  wartosc: number;
  jednostka: 'kN/m' | 'kN/m²' | 'kN';
  /** To samo w kg/m, kg/m² albo kg. */
  kilogramy: number;
  /** Gotowe do dopisania do projektu. */
  obciazenie: Obciazenie;
  /** Warunek, który przekroczy się pierwszy, policzony przy podanej wartości. */
  decyduje: Przyczyna;
  /** Co przekroczy się potem i przy jakiej wartości, gdyby pierwszy warunek naprawić. null = nic więcej nie zależy od tego obciążenia. */
  nastepne: { wartosc: number; przyczyna: Przyczyna } | null;
  /**
   * Prawda, gdy wytężenie skacze: przy tej wartości jest jeszcze zapas, a tuż za nią warunek od razu jest przekroczony.
   * Wtedy wstawienie wyniku do projektu pokaże mniej niż 100%.
   */
  skok: boolean;
  /**
   * Nie ograniczają obciążenia, ale trzeba o nich powiedzieć: warunki konstrukcyjne, których belka nie spełnia,
   * i te, które spełnia tylko pod warunkiem, np. gdy pręty nad podporą są zagięte albo półka ma pręty poprzeczne.
   */
  zastrzezenia: Sprawdzenie[];
  zdanie: string;
}

export type OdpowiedzObciazenia =
  | Uniesie
  | {
    /** Warunki są przekroczone już bez dodatkowego obciążenia. */
    rodzaj: 'nieUniesieObecnego';
    decyduje: Przyczyna;
    /** Wszystkie przekroczone, od najgorszego. */
    przekroczone: Sprawdzenie[];
    /** Ile nośności brakuje, w jednostce sprawdzenia. */
    brakuje: { wartosc: number; jednostka: string };
    zastrzezenia: Sprawdzenie[];
    zdanie: string;
  }
  /** To obciążenie niczego w belce nie zmienia, np. siła wprost nad podporą. */
  | { rodzaj: 'bezGranicy'; zastrzezenia: Sprawdzenie[]; zdanie: string }
  /** Program nie umie policzyć tej belki: jest mechanizmem, tarczą albo może się przewrócić na bok. */
  | { rodzaj: 'nieDaSiePoliczyc'; sprawdzenie: Sprawdzenie | null; zdanie: string };

export function ileUniesie(projekt: Projekt, pytanie: Pytanie, beton?: BetonZBadan): OdpowiedzObciazenia {
  const ocen = stanowisko(projekt, pytanie, beton && zBadan(beton));
  if (typeof ocen === 'string') return { rodzaj: 'nieDaSiePoliczyc', sprawdzenie: null, zdanie: ocen };

  const dzis = ocen(0);
  const pozaModelem = [dzis, ocen(PROBNE)].flatMap((o) => o.sprawdzenia.filter((s) => POZA_MODELEM.has(s.id) && przekroczone(s)))[0];
  if (pozaModelem) return { rodzaj: 'nieDaSiePoliczyc', sprawdzenie: pozaModelem, zdanie: pozaModelem.opis };
  const zle = niespelnione(dzis, pytanie);
  if (zle.length > 0) return nieUniesieObecnego(dzis, zle);

  const granica = pierwszePrzekroczenie(ocen, pytanie, new Set(), 0, DOKLADNOSC.wynik);
  if (!granica) {
    return { rodzaj: 'bezGranicy', zastrzezenia: zastrzezenia(dzis), zdanie: 'To obciążenie nie zmienia wytężenia belki. Sprawdź to, na czym ona leży.' };
  }
  const { dobra, winny } = granica;
  const potem = pierwszePrzekroczenie(ocen, pytanie, new Set([winny.id]), dobra.q, DOKLADNOSC.nastepne);
  const mianownik = pytanie.obciazenie.rodzaj === 'powierzchniowe' ? pytanie.obciazenie.szerokosc : 1;
  const przyczyna = przyczynaPrzy(dobra, winny);
  const wynik = {
    rodzaj: 'uniesie', wartosc: dobra.q / mianownik, jednostka: JEDNOSTKA[pytanie.obciazenie.rodzaj], kilogramy: (dobra.q / mianownik / G) * 1000,
    obciazenie: utworzObciazenie(projekt, pytanie, dobra.q), decyduje: przyczyna,
    nastepne: potem && { wartosc: potem.dobra.q / mianownik, przyczyna: przyczynaPrzy(potem.dobra, potem.winny) },
    skok: przyczyna.sprawdzenie.wytezenie < 1 - DOKLADNOSC.wynik.wytezenia,
    zastrzezenia: zastrzezenia(dobra),
  } as const;
  return { ...wynik, zdanie: zdanieUniesie(wynik, pytanie) };
}

// --- Istniejąca belka ---

/** Czego o belce nie wiadomo na pewno. Projekt opisuje wtedy to, co najbardziej prawdopodobne. */
export type Niewiadoma = 'beton' | 'stal' | 'strzemiona' | 'pretyGorne' | 'zakotwienie';

export interface StanIstniejacej {
  beton?: BetonZBadan;
  niewiadome: readonly Niewiadoma[];
}

export interface OdpowiedzIstniejacej {
  /** Belka taka, jak opisano ją w projekcie. */
  prawdopodobnie: OdpowiedzObciazenia;
  /** Ta sama belka, ale za każdą niewiadomą stoi najgorsza możliwość. */
  ostroznie: OdpowiedzObciazenia;
  /** Co przyjęto w wariancie ostrożnym, po jednym zdaniu na niewiadomą. */
  zalozenia: string[];
  zdanie: string;
}

interface Wariant {
  projekt: Projekt;
  beton: BetonZBadan | undefined;
}

const NAJSLABSZA_STAL: GatunekStali = 'St0S-b';
/** Beton B10, najsłabszy spotykany w dawnych belkach. */
const NAJSLABSZY_BETON: BetonZBadan = { charakterystyczna: 8 };

/** Najgorsza możliwość dla każdej niewiadomej. */
const OSTROZNIE: Record<Niewiadoma, { zalozenie: string; przyjmij: (w: Wariant) => Wariant }> = {
  beton: { zalozenie: 'Beton B10, f_ck = 8 MPa.', przyjmij: (w) => ({ ...w, beton: NAJSLABSZY_BETON }) },
  stal: {
    zalozenie: 'Pręty i strzemiona gładkie ze stali St0S, f_yk = 220 MPa.',
    przyjmij: (w) => ({ ...w, projekt: { ...w.projekt, materialy: { ...w.projekt.materialy, stalPodluzna: NAJSLABSZA_STAL, stalStrzemion: NAJSLABSZA_STAL } } }),
  },
  strzemiona: { zalozenie: 'Strzemion nie ma.', przyjmij: (w) => ({ ...w, projekt: { ...w.projekt, zbrojenie: { ...w.projekt.zbrojenie, strzemiona: [] } } }) },
  pretyGorne: {
    zalozenie: 'Prętów górnych nie ma.',
    przyjmij: (w) => ({ ...w, projekt: { ...w.projekt, zbrojenie: { ...w.projekt.zbrojenie, prety: w.projekt.zbrojenie.prety.filter((g) => g.polozenie !== 'gora') } } }),
  },
  zakotwienie: {
    zalozenie: 'Pręty wchodzą za lico podpory tylko na 10 średnic, bez haków.',
    przyjmij: (w) => {
      const { belka, zbrojenie } = w.projekt;
      const krotko = 10 * Math.min(...zbrojenie.prety.map((g) => g.srednica));
      const podpory = belka.podpory.map((p) => ({ ...p, zakotwienie: Math.max(0, Math.min(krotko, dlugoscZaLicem(p, zbrojenie.otulina))) }));
      return { ...w, projekt: { ...w.projekt, belka: { ...belka, podpory } } };
    },
  },
};

export function ileUniesieIstniejaca(projekt: Projekt, pytanie: Pytanie, { beton, niewiadome }: StanIstniejacej): OdpowiedzIstniejacej {
  const prawdopodobnie = ileUniesie(projekt, pytanie, beton);
  if (niewiadome.length === 0) return { prawdopodobnie, ostroznie: prawdopodobnie, zalozenia: [], zdanie: prawdopodobnie.zdanie };
  const rozne = [...new Set(niewiadome)];
  const wariant = rozne.reduce<Wariant>((w, n) => OSTROZNIE[n].przyjmij(w), { projekt, beton });
  const ostroznie = ileUniesie(wariant.projekt, pytanie, wariant.beton);
  const wGorszymRazie = ostroznie.rodzaj === 'uniesie' ? `na pewno tylko ${ilosc(ostroznie)}` : 'w najgorszym razie nie uniesie nawet tego, co już na niej jest';
  return {
    prawdopodobnie, ostroznie, zalozenia: rozne.map((n) => OSTROZNIE[n].zalozenie),
    zdanie: prawdopodobnie.rodzaj === 'uniesie' && (ostroznie.rodzaj === 'uniesie' || ostroznie.rodzaj === 'nieUniesieObecnego')
      ? `Belka prawdopodobnie uniesie jeszcze ${ilosc(prawdopodobnie)}, a ${wGorszymRazie}, dopóki nie sprawdzisz niewiadomych na miejscu.`
      : prawdopodobnie.zdanie,
  };
}

/** `betonZeSredniej` odwraca się dla każdego f_ck: powyżej 8 MPa f_cm = f_ck + 8, a niżej f_cm = 2·f_ck. */
const zBadan = (b: BetonZBadan): Beton => betonZeSredniej('srednia' in b ? b.srednia : Math.min(b.charakterystyczna + 8, 2 * b.charakterystyczna));

// --- Obciążenie ---

const G = 9.81;
const JEDNOSTKA = { liniowe: 'kN/m', powierzchniowe: 'kN/m²', sila: 'kN' } as const;
const NAZWA_POCHODZENIA: Record<Pochodzenie['rodzaj'], string> = { stale: 'obciążenia stałego', uzytkowe: 'obciążenia użytkowego', sprzet: 'sprzętu na stałe' };

function dzialanie({ obciazenia }: Projekt, p: Pochodzenie): IdOddzialywania {
  switch (p.rodzaj) {
    case 'stale':
      return 'G';
    case 'sprzet':
      return 'E';
    case 'uzytkowe':
      return p.kategoria ?? obciazenia.find((o) => TABELA_ODDZIALYWAN[o.dzialanie].grupa === 'uzytkowe')?.dzialanie ?? 'A';
    default:
      return p satisfies never;
  }
}

/** @param q kN/m na belce albo kN */
function utworzObciazenie(projekt: Projekt, { obciazenie: o, pochodzenie }: Pytanie, q: number): Obciazenie {
  let id = 'dodatkowe';
  while (projekt.obciazenia.some((inne) => inne.id === id)) id += '-1';
  const wspolne = { id, nazwa: 'Dodatkowe', dzialanie: dzialanie(projekt, pochodzenie), mimosrod: o.mimosrod ?? 0 };
  return o.rodzaj === 'sila' ? { ...wspolne, rodzaj: 'sila', x: o.x, P: q }
    : { ...wspolne, rodzaj: 'liniowe', x1: o.odX ?? 0, x2: o.doX ?? projekt.belka.dlugosc, q1: q, q2: q };
}

// --- Ocena belki przy jednym obciążeniu ---

interface Ocena extends OcenaBelki {
  /** kN/m na belce albo kN. */
  q: number;
}

type Ocen = (q: number) => Ocena;

/**
 * Liczy te same sprawdzenia co `analizuj`, ale model i statykę buduje raz, bo siły rosną proporcjonalnie do obciążenia.
 * Pozwala też wstawić zmierzony beton. Zwraca powód, gdy belki nie da się policzyć.
 */
function stanowisko(projekt: Projekt, pytanie: Pytanie, beton: Beton | undefined): Ocen | string {
  const model = (p: Projekt): Model => {
    const m = zbudujModel(p);
    return beton ? { ...m, beton, beton28: beton } : m;
  };
  const jednostkowe = utworzObciazenie(projekt, pytanie, 1);
  const zObciazeniem = (q: number): Projekt => ({ ...projekt, obciazenia: [...projekt.obciazenia, utworzObciazenie(projekt, pytanie, q)] });
  const [bez, z] = [model(projekt), model(zObciazeniem(1))];
  const statykaBez = przypadkiPodstawowe(bez);
  const statykaZ = przypadkiPodstawowe(z);
  if (!statykaBez.ok) return statykaBez.blad.opis;
  if (!statykaZ.ok) return statykaZ.blad.opis;

  const zUzytkowalnoscia = pytanie.warunki === 'nosnoscIUzytkowalnosc';
  const zapamietane = new Map<number, Ocena>();
  return (q) => {
    const gotowa = zapamietane.get(q);
    if (gotowa) return gotowa;
    // Bez obciążenia liczymy sam projekt, żeby zerowa siła skupiona nie zmieniała niczego samą obecnością.
    const ocena = q === 0 ? ocenBelke(bez, statykaBez.wartosc, zUzytkowalnoscia)
      : ocenBelke({ ...z, projekt: zObciazeniem(q) }, statykaZ.wartosc.map((p) => (p.idObciazenia === jednostkowe.id ? przemnoz(p, q) : p)), zUzytkowalnoscia);
    const wynik = { ...ocena, q };
    zapamietane.set(q, wynik);
    return wynik;
  };
}

function przemnoz(p: Przypadek, q: number): Przypadek {
  const razy = (t: Tablica) => t.map((v) => v * q);
  return {
    ...p, ugiecie: razy(p.ugiecie), sily: { M: razy(p.sily.M), V: razy(p.sily.V), T: razy(p.sily.T) },
    reakcje: p.reakcje.map((r) => ({ ...r, R: r.R * q, M: r.M * q, T: r.T * q })),
  };
}

// --- Warunki ---

/** Nie mówią, ile belka uniesie, tylko że wzory belkowe jej nie opisują. */
const POZA_MODELEM: ReadonlySet<string> = new Set(['granicaBelki', 'smukloscBoczna']);

/** Warunki, które ograniczają obciążenie. Wyrwanie prętów z podpory norma opisuje przy szczegółach, ale belka się od niego zawala. */
function ogranicza(s: Sprawdzenie, { warunki }: Pytanie): boolean {
  if (s.grupa === 'nosnosc') return !POZA_MODELEM.has(s.id);
  if (s.id === 'zakotwienieNaPodporze') return true;
  return warunki === 'nosnoscIUzytkowalnosc' && s.grupa === 'uzytkowalnosc' && !iloscZbrojenia(s) && s.id !== MOCNE_PELZANIE;
}

/** Za tą granicą norma każe tylko inaczej liczyć pełzanie, a ugięcie już to robi. Sprawdzenie nigdy nie jest więc przekroczone. */
const MOCNE_PELZANIE = 'sgu-beton-quasi-stala';

/** Najmniejsze zbrojenie na rysy nie zależy od obciążenia, więc nie odpowiada na pytanie „ile”. */
const iloscZbrojenia = (s: Sprawdzenie): boolean => /^sgu-(as-min|boki)/.test(s.id);

/** Najpierw nośność, potem użytkowanie, a w grupie od najgorszego. */
const niespelnione = (o: Ocena, p: Pytanie, pomin?: ReadonlySet<string>): Sprawdzenie[] =>
  o.sprawdzenia.filter((s) => przekroczone(s) && ogranicza(s, p) && !pomin?.has(s.id)).sort((a, b) =>
    Number(a.grupa === 'uzytkowalnosc') - Number(b.grupa === 'uzytkowalnosc') || b.wytezenie - a.wytezenie);

const zastrzezenia = (o: Ocena): Sprawdzenie[] =>
  o.sprawdzenia.filter((s) => (przekroczone(s) ? iloscZbrojenia(s) || (s.grupa === 'konstrukcja' && s.id !== 'zakotwienieNaPodporze') : podWarunkiem(s)));

/** Spełnione, o ile w belce jest coś, czego projekt nie opisuje: zagięcie prętów albo pręty poprzeczne półki. */
const podWarunkiem = (s: Sprawdzenie): boolean => /Zagnij pręty|jeśli dostanie pręty/.test(s.opis);

/** Warunek przy danym obciążeniu. Sprawdzenie bierzemy stamtąd, a nazwę z miejsca, w którym został przekroczony. */
function przyczynaPrzy(o: Ocena, winny: Sprawdzenie): Przyczyna {
  const sprawdzenie = o.sprawdzenia.find((s) => s.id === winny.id)!;
  return { sprawdzenie, element: elementSprawdzenia(o, sprawdzenie) };
}

// --- Szukanie ---

/** Obciążenie, przy którym sprawdzamy, co ono w ogóle zmienia, kN/m albo kN. */
const PROBNE = 1;
/** Powyżej tej wartości uznajemy, że obciążenie niczego nie ogranicza. */
const NAJWIECEJ = 1e6;
/** Na tyle kroków dzielimy zakres do przewidywanej granicy. */
const KROKI = { nosnosc: 24, nosnoscIUzytkowalnosc: 12 } as const;

interface Dokladnosc {
  /** O tyle wytężenie może być mniejsze od 1. */
  wytezenia: number;
  /** O tyle dwa sąsiednie obciążenia mogą się różnić, względnie. */
  obciazenia: number;
}
const DOKLADNOSC = { wynik: { wytezenia: 2e-4, obciazenia: 1e-3 }, nastepne: { wytezenia: 5e-3, obciazenia: 1e-2 } } satisfies Record<string, Dokladnosc>;
/** Przy skoku zawężamy tak długo, aż oba obciążenia różnią się o tyle, względnie. */
const SZEROKOSC_SKOKU = 1e-5;

interface Granica {
  /** Największe obciążenie, przy którym warunki są spełnione. */
  dobra: Ocena;
  /** Warunek, który tuż za nim jest przekroczony najbardziej. */
  winny: Sprawdzenie;
}

/** Pierwsze przekroczenie powyżej `od`. null = nie ma go nawet przy ogromnym obciążeniu. */
function pierwszePrzekroczenie(ocen: Ocen, pytanie: Pytanie, pomin: ReadonlySet<string>, od: number, dokladnosc: Dokladnosc): Granica | null {
  const wytezenia = (q: number) => new Map(ocen(q).sprawdzenia.filter((s) => ogranicza(s, pytanie) && !pomin.has(s.id) && s.status !== 'nieDotyczy')
    .map((s) => [s.id, Number.isNaN(s.wytezenie) ? Infinity : s.wytezenie]));
  const nadmiar = (q: number) => Math.max(0, ...wytezenia(q).values()) - 1;

  // Granicę przewidujemy z przyrostu każdego warunku. Służy tylko do doboru kroku, więc nie musi być dokładna.
  const baza = wytezenia(od);
  let przewidywana = Infinity;
  for (const [id, w] of wytezenia(od + PROBNE)) {
    const przyrost = w - (baza.get(id) ?? 0);
    if (przyrost > 1e-9) przewidywana = Math.min(przewidywana, Math.max(0, (1 - w) / przyrost) + PROBNE);
  }
  if (przewidywana === Infinity) przewidywana = PROBNE;

  let krok = przewidywana / KROKI[pytanie.warunki];
  let a = od;
  let b = od + krok;
  for (let i = 1; nadmiar(b) <= 0; i++) {
    if (b > NAJWIECEJ) return null;
    if (i > 2 * KROKI[pytanie.warunki]) krok *= 2;
    a = b;
    b += krok;
  }

  let [fa, fb] = [nadmiar(a), nadmiar(b)];
  for (let i = 0; i < 80; i++) {
    const blisko = -fa <= dokladnosc.wytezenia;
    if ((blisko && b - a <= dokladnosc.obciazenia * a) || b - a <= SZEROKOSC_SKOKU * b) break;
    const polowa = (a + b) / 2;
    const sieczna = Number.isFinite(fb) ? a + ((b - a) * -fa) / (fb - fa) : polowa;
    // Gdy jeden koniec leży już przy granicy, próbujemy tuż obok niego. Co trzeci krok połowi przedział, więc skok też się znajdzie.
    const obok = (dokladnosc.obciazenia / 2) * a;
    const c = i % 3 === 2 ? polowa : blisko ? Math.min(a + obok, polowa) : fb <= dokladnosc.wytezenia ? Math.max(b - obok, polowa) : sieczna;
    const q = c > a && c < b ? c : polowa;
    const f = nadmiar(q);
    if (f <= 0) [a, fa] = [q, f];
    else [b, fb] = [q, f];
  }
  const winny = niespelnione(ocen(b), pytanie, pomin)[0]!;
  // Wynik trafiony w 1 co do ostatniej cyfry mógłby po wstawieniu do projektu wyjść o jedno zaokrąglenie za duży.
  return { dobra: ocen(fa > -1e-9 && a > od ? a - (a - od) * 1e-6 : a), winny };
}

// --- Zdania ---

/** W dół, żeby zaokrąglenie nigdy nie dodało obciążenia. */
const wDol = (v: number, miejsca: number): string => pl(Math.floor(v * 10 ** miejsca + 1e-9) / 10 ** miejsca, miejsca);

function ilosc({ wartosc, jednostka, kilogramy }: Pick<Uniesie, 'wartosc' | 'jednostka' | 'kilogramy'>): string {
  const miejsca = wartosc < 10 ? 2 : 1;
  return `${wDol(wartosc, miejsca)} ${jednostka} (${wDol(kilogramy, 0)} ${jednostka.replace('kN', 'kg')})`;
}

const gdzie = ({ x }: Sprawdzenie): string => (x === null ? '' : ` w x = ${pl(x, 2)} m`);
const zMalej = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1);

const zdanieUniesie = (u: Omit<Uniesie, 'zdanie'>, { pochodzenie }: Pytanie): string =>
  `Belka uniesie jeszcze ${ilosc(u)} ${NAZWA_POCHODZENIA[pochodzenie.rodzaj]}, a ${u.skok ? 'tuż za tą wartością nagle przekroczy się' : 'decyduje'} ${zMalej(u.decyduje.sprawdzenie.nazwa)}${gdzie(u.decyduje.sprawdzenie)}: ${u.decyduje.element.opis}.`;

function nieUniesieObecnego(o: Ocena, zle: Sprawdzenie[]): OdpowiedzObciazenia {
  const s = zle[0]!;
  const decyduje = przyczynaPrzy(o, s);
  const brakuje = { wartosc: Math.abs(s.wartosc - s.granica), jednostka: s.jednostka };
  const ile = s.jednostka ? `${pl(brakuje.wartosc, brakuje.wartosc < 10 ? 2 : 1)} ${s.jednostka}` : `${pl(100 * brakuje.wartosc)}%`;
  return {
    rodzaj: 'nieUniesieObecnego', decyduje, przekroczone: zle, brakuje, zastrzezenia: zastrzezenia(o),
    zdanie: s.grupa === 'uzytkowalnosc'
      ? `Belka się nie zniszczy, ale już dziś nie spełnia warunku „${zMalej(s.nazwa)}”${gdzie(s)}: przekracza granicę o ${ile}.`
      : `Belka nie uniesie nawet tego, co już na niej jest: ${zMalej(s.nazwa)}${gdzie(s)}, brakuje ${ile} (${decyduje.element.opis}).`,
  };
}
