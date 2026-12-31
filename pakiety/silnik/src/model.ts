/**
 * Model obliczeniowy: projekt przeliczony raz na to, czego potrzebują wszystkie moduły.
 * Siatka stacji, przekroje o stałym zbrojeniu i własności materiałów mają tu jednego właściciela.
 */
import { DOMYSLNE } from './domyslne.ts';
import { betonKlasy, betonWWieku, betonZBadan, betonZKruszywem, stalGatunku, type Beton, type Stal } from './materialy.ts';
import type { OsPodpory } from './oparcie.ts';
import { geometriaPrzekroju, type Geometria, type Strona } from './przekroj/geometria.ts';
import { przestrzenBelki, trzymanaZBoku, type Przestrzen } from './przekroj/kierunek.ts';
import { kawalkiPreta, type KawalekPreta } from './przekroj/kawalki.ts';
import { poleKola, rozmiescPrety, type PretWPrzekroju } from './przekroj/prety.ts';
import { rozciaganaPolka, rozpietosciZastepcze, wysiegi, zwezPolke, type RozpietosciZastepcze, type ZwezonaPolka } from './przekroj/wspolpraca.ts';
import type { Plyta } from './plyta/schemat.ts';
import type { Projekt } from './schemat.ts';
import { stacjeStref, strefyPodpor, type StrefaPodpory } from './statyka/moment-podporowy.ts';
import type { Sytuacja, Tablica } from './wyniki.ts';

export interface StrzemionaSekcji {
  indeksStrefy: number;
  srednica: number;
  /** W jednym środniku. */
  ramiona: number;
  rozstaw: number;
  /** Pole wszystkich ramion we wszystkich środnikach, mm². */
  Asw: number;
  /**
   * Pole ramion, które przy skręcaniu pracują w jednej ściance rury, mm². W litym przekroju to jedno skrajne ramię,
   * a w skrzynce wszystkie ramiona ścianki.
   */
  Asw1: number;
}

/** Odcinek belki, na którym zbrojenie się nie zmienia. Nośności liczymy raz na sekcję. */
export interface Sekcja {
  indeks: number;
  odX: number;
  doX: number;
  prety: PretWPrzekroju[];
  strzemiona: StrzemionaSekcji | null;
  zakotwieniaW_m?: number;
  /**
   * Przekrój, w którym ściskana półka ma szerokość współpracującą, 5.3.2.1. Osobno dla każdej strony rozciąganej, bo po przeciwnej leży inna
   * półka. Brak = pracuje na całej podanej szerokości.
   */
  zwezone?: Partial<Record<Strona, { geometria: Geometria; polka: ZwezonaPolka }>>;
}

/** Beton, który w tym odcinku belki pracuje na zginanie. Kształt do rysowania i ciężar belki są zawsze w `Model.geometria`. */
export const pracujacy = (model: Pick<Model, 'geometria'>, sekcja: Pick<Sekcja, 'zwezone'>, rozciagana: Strona): Geometria =>
  sekcja.zwezone?.[rozciagana]?.geometria ?? model.geometria;

/**
 * Przekrój, który pęka, do zbrojenia minimalnego: obie półki mają szerokość współpracującą, także rozciągana. `polka` to ta rozciągana, gdy podano
 * szerszą. Belka, która liczy całą podaną półkę, liczy ją i tutaj.
 */
export function pekajacy(model: Model, sekcja: Sekcja, rozciagana: Strona): { geometria: Geometria; polka: ZwezonaPolka | null } {
  const { projekt: { przekroj } } = model;
  const polka = model.calaPolka ? null : rozciaganaPolka(przekroj, model.rozpietosci, sekcja, rozciagana);
  if (!polka || polka.bEff >= polka.b) return { geometria: pracujacy(model, sekcja, rozciagana), polka: null };
  const zwezone = [polka, sekcja.zwezone?.[rozciagana]?.polka].filter((q) => q !== undefined);
  return { geometria: geometriaPrzekroju(zwezone.reduce((p, z) => wysiegi(przekroj).find((q) => q.strona === z.strona)!.zmien(p, z.bEff), przekroj)), polka };
}

export interface Model {
  wyrownaneMomenty?: true;
  plyta?: Plyta;
  projekt: Projekt;
  geometria: Geometria;
  /** Beton w chwili obciążenia, t₀. Przed 28. dniem jest słabszy od swojej klasy. Bierze go każde sprawdzenie nośności, rys i ugięcia. */
  beton: Beton;
  /** Beton po 28 dniach, czyli klasa z projektu, albo beton z badań. Do pełzania, trwałości i zbrojenia minimalnego, które musi unieść pęknięcie mocniejszego betonu. */
  beton28: Beton;
  /** Czy mocno ściśnięty beton pełza szybciej niż proporcjonalnie, 3.1.4(4). */
  pelzanieNieliniowe: boolean;
  stal: Stal;
  stalStrzemion: Stal;
  /** Pręty każdej grupy, indeks zgodny z `projekt.zbrojenie.prety`. */
  prety: PretWPrzekroju[][];
  /** Każda grupa podzielona w przegubach, indeks jak w `prety`. Bez przegubów to jeden kawałek, od `odX` do `doX`. */
  kawalki: KawalekPreta[][];
  sekcje: Sekcja[];
  /** Stacje, m. W miejscu skoku siły lub zmiany zbrojenia podwojone. */
  x: Tablica;
  /** Numer sekcji dla każdej stacji. */
  sekcjaStacji: Uint16Array;
  /** Od czego zależy szerokość współpracująca półek w każdym przęśle i na każdym wsporniku. Puste, gdy przekrój nie ma półek. */
  rozpietosci: RozpietosciZastepcze[];
  /** Półki pracują na całej podanej szerokości, bo belka zgina się też w bok albo wybrano takie uproszczenie. */
  calaPolka: boolean;
  /** Co belka przenosi oprócz zginania w pionie. null = nic, więc idzie zwykłą drogą. */
  przestrzen: Przestrzen | null;
  osPodpor: OsPodpory;
  /** Podpory pośrednie, nad którymi moment się zmniejsza. Pusta w belce z `przestrzen`: tam zostaje moment z osi, po bezpiecznej stronie. */
  strefyPodpor: StrefaPodpory[];
  /** Z której sytuacji obliczeniowej brać kombinacje nośności. Brak = ze wszystkich naraz. Ustawia to `wSytuacji` razem ze współczynnikami materiałów. */
  sytuacja?: Sytuacja;
}

const LICZBA_ODCINKOW = 160;

/** Położenia porównujemy przez równość, więc każde przechodzi przez to samo zaokrąglenie do 1 µm. */
export const zaokraglijX = (x: number): number => Math.round(x * 1e6) / 1e6;

/**
 * Uproszczenia, które wybiera kod, a nie użytkownik. Zestaw przykładów z eksperymentu i wartości odniesienia z bibliotek Pythona
 * policzono, zanim silnik poznał oba zjawiska, więc muszą dalej dawać te same liczby.
 */
export interface Uproszczenia {
  /** Pełzanie proporcjonalne do naprężenia także powyżej 0,45·f_ck. */
  pelzanieLiniowe?: boolean;
  /** Beton ma swoją klasę niezależnie od wieku w chwili obciążenia. */
  betonPo28Dniach?: boolean;
  /** Półka pracuje na całej podanej szerokości, także gdy jest szersza, niż pozwala (5.7a). */
  calaPolka?: boolean;
  osPodpor?: OsPodpory;
}

/** @param zRamy siły, które belce daje rama, choć na samej belce nic nie leży w tych kierunkach */
export function zbudujModel(projekt: Projekt, { pelzanieLiniowe = false, betonPo28Dniach = false, calaPolka = false, osPodpor = 'teoretyczna' }: Uproszczenia = {}, zRamy: Partial<Pick<Przestrzen, 'N' | 'bok'>> = {}): Model {
  const L = projekt.belka.dlugosc;
  const { beton: klasa, betonZBadan: zBadan, cement = DOMYSLNE.cement, rodzajKruszywa = DOMYSLNE.rodzajKruszywa } = projekt.materialy;
  const beton28 = betonZKruszywem(zBadan ? betonZBadan(zBadan) : betonKlasy(klasa), rodzajKruszywa);
  const geometria = geometriaPrzekroju(projekt.przekroj);
  const prety = rozmiescPrety(projekt, geometria);
  const zObciazen = przestrzenBelki(projekt);
  const przestrzen: Przestrzen | null = zRamy.N || zRamy.bok
    ? { bok: zRamy.bok || (zObciazen?.bok ?? false), N: zRamy.N || (zObciazen?.N ?? false), trzymana: trzymanaZBoku(projekt) } : zObciazen;
  const rozpietosci = wysiegi(projekt.przekroj).length > 0 ? rozpietosciZastepcze(projekt) : [];
  // Belka zginana też w bok liczy cały podany przekrój, a o zbyt szerokiej półce mówi uwaga.
  const zwezone = calaPolka || przestrzen ? [] : rozpietosci.map((r) => ({ odX: r.odX, doX: r.doX, polki: zwezonePolki(projekt, r) }));
  const kawalki = projekt.zbrojenie.prety.map((g) => kawalkiPreta(projekt.belka, g));
  const sekcje = podzielNaSekcje(projekt, geometria, prety, kawalki, L, zwezone.some((z) => z.polki) ? zwezone : []);
  const strefy = przestrzen ? [] : strefyPodpor({ projekt, geometria, osPodpor });
  const x = siatkaStacji(projekt, sekcje, L, stacjeStref(strefy));
  return {
    projekt,
    geometria,
    beton: betonPo28Dniach || zBadan ? beton28 : betonWWieku(beton28, projekt.srodowisko.wiekObciazenia, cement),
    beton28,
    pelzanieNieliniowe: !pelzanieLiniowe,
    stal: stalGatunku(projekt.materialy.stalPodluzna),
    stalStrzemion: stalGatunku(projekt.materialy.stalStrzemion),
    prety,
    kawalki,
    sekcje,
    x,
    sekcjaStacji: przypiszSekcje(x, sekcje),
    rozpietosci,
    calaPolka: calaPolka || przestrzen !== null,
    przestrzen,
    osPodpor,
    strefyPodpor: strefy,
  };
}

/** Zwężone półki w jednym przęśle albo na jednym wsporniku. Brak = żadnej nie trzeba zwężać. */
function zwezonePolki({ przekroj }: Projekt, r: RozpietosciZastepcze): Sekcja['zwezone'] {
  const wynik: NonNullable<Sekcja['zwezone']> = {};
  for (const rozciagana of ['dol', 'gora'] as const) {
    const z = zwezPolke(przekroj, r, rozciagana);
    if (z) wynik[rozciagana] = { geometria: geometriaPrzekroju(z.przekroj), polka: z.polka };
  }
  return wynik.dol || wynik.gora ? wynik : undefined;
}

function podzielNaSekcje(projekt: Projekt, { srodniki, otwor }: Geometria, prety: PretWPrzekroju[][], kawalki: KawalekPreta[][], L: number, zwezone: { odX: number; doX: number; polki: Sekcja['zwezone'] }[]): Sekcja[] {
  const { strzemiona } = projekt.zbrojenie;
  // Każde przęsło może mieć inną szerokość współpracującą, więc wtedy sekcje kończą się też nad podporami.
  const granice = posortowaneRozne([0, L, ...kawalki.flat().flatMap((k) => [k.od, k.do]), ...[...strzemiona, ...zwezone].flatMap((g) => [g.odX, g.doX])], L);
  return granice.slice(0, -1).map((odX, indeks) => {
    const doX = granice[indeks + 1]!;
    const srodek = (odX + doX) / 2;
    const zawiera = (g: { odX: number; doX: number }) => g.odX <= srodek && srodek <= g.doX;
    const indeksStrefy = strzemiona.findIndex(zawiera);
    const strefa = strzemiona[indeksStrefy];
    const polki = zwezone.find((z) => z.odX <= srodek && srodek <= z.doX)?.polki;
    return {
      indeks,
      odX,
      doX,
      prety: kawalki.flatMap((k, i) => (k.some((q) => q.od <= srodek && srodek <= q.do) ? prety[i]! : [])),
      strzemiona: strefa
        ? {
            indeksStrefy,
            srednica: strefa.srednica,
            ramiona: strefa.ramiona,
            rozstaw: strefa.rozstaw,
            Asw: srodniki.length * strefa.ramiona * poleKola(strefa.srednica),
            Asw1: (otwor ? strefa.ramiona : 1) * poleKola(strefa.srednica),
          }
        : null,
      ...(polki && { zwezone: polki }),
    };
  });
}

/** Siatka równomierna plus wszystkie miejsca charakterystyczne. Miejsca skoku występują dwa razy. */
function siatkaStacji(projekt: Projekt, sekcje: Sekcja[], L: number, wPodporach: readonly number[]): Tablica {
  const skoki: number[] = sekcje.slice(1).map((s) => s.odX);
  const zalamania: number[] = [...wPodporach];
  for (const p of [...projekt.belka.podpory, ...(projekt.belka.przeguby ?? [])]) skoki.push(p.x);
  for (const o of projekt.obciazenia) {
    switch (o.rodzaj) {
      case 'sila':
      case 'moment':
      case 'skrecajacy':
        skoki.push(o.x);
        break;
      case 'liniowe':
      case 'skrecajace_liniowe':
        zalamania.push(o.x1, o.x2);
        break;
      case 'pojazd':
        skoki.push(...o.osie.map((os) => o.x + os.dx));
        break;
      case 'temperatura':
        break;
      default:
        o satisfies never;
    }
  }
  const wewnatrz = (v: number) => zaokraglijX(v) > 0 && zaokraglijX(v) < zaokraglijX(L);
  const podwojne = posortowaneRozne(skoki.filter(wewnatrz), L);
  const pojedyncze = Array.from({ length: LICZBA_ODCINKOW + 1 }, (_, i) => zaokraglijX((L * i) / LICZBA_ODCINKOW));
  // Punkt siatki tuż obok miejsca charakterystycznego nic nie wnosi, a psuje szerokości na wykresach.
  const minOdstep = L / LICZBA_ODCINKOW / 4;
  const wazne = posortowaneRozne([0, L, ...podwojne, ...zalamania.filter(wewnatrz)], L);
  const zwykle = pojedyncze.filter((v) => wazne.every((w) => Math.abs(w - v) > minOdstep));
  return Float64Array.from([...wazne, ...podwojne, ...zwykle].sort((a, b) => a - b));
}

/** Pierwszy element pary podwojonej należy do sekcji po lewej, drugi do sekcji po prawej. */
function przypiszSekcje(x: Tablica, sekcje: Sekcja[]): Uint16Array {
  const wynik = new Uint16Array(x.length);
  let s = 0;
  for (let i = 0; i < x.length; i++) {
    const drugiZPary = i > 0 && x[i] === x[i - 1];
    while (s < sekcje.length - 1 && (x[i]! > sekcje[s]!.doX || (x[i] === sekcje[s]!.doX && drugiZPary))) s++;
    wynik[i] = s;
  }
  return wynik;
}

function posortowaneRozne(wartosci: number[], L: number): number[] {
  return [...new Set(wartosci.map((w) => zaokraglijX(Math.min(Math.max(w, 0), L))))].sort((a, b) => a - b);
}
