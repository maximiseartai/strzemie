/**
 * Model obliczeniowy: projekt przeliczony raz na to, czego potrzebują wszystkie moduły.
 * Siatka stacji, przekroje o stałym zbrojeniu i własności materiałów mają tu jednego właściciela.
 */
import { DOMYSLNE } from './domyslne.ts';
import { betonKlasy, betonWWieku, betonZBadan, betonZKruszywem, stalGatunku, type Beton, type Stal } from './materialy.ts';
import { geometriaPrzekroju, type Geometria } from './przekroj/geometria.ts';
import { przestrzenBelki, type Przestrzen } from './przekroj/kierunek.ts';
import { poleKola, rozmiescPrety, type PretWPrzekroju } from './przekroj/prety.ts';
import type { Projekt } from './schemat.ts';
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
}

export interface Model {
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
  sekcje: Sekcja[];
  /** Stacje, m. W miejscu skoku siły lub zmiany zbrojenia podwojone. */
  x: Tablica;
  /** Numer sekcji dla każdej stacji. */
  sekcjaStacji: Uint16Array;
  /** Co belka przenosi oprócz zginania w pionie. null = nic, więc idzie zwykłą drogą. */
  przestrzen: Przestrzen | null;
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
}

export function zbudujModel(projekt: Projekt, { pelzanieLiniowe = false, betonPo28Dniach = false }: Uproszczenia = {}): Model {
  const L = projekt.belka.dlugosc;
  const { beton: klasa, betonZBadan: zBadan, cement = DOMYSLNE.cement, rodzajKruszywa = DOMYSLNE.rodzajKruszywa } = projekt.materialy;
  const beton28 = betonZKruszywem(zBadan ? betonZBadan(zBadan) : betonKlasy(klasa), rodzajKruszywa);
  const geometria = geometriaPrzekroju(projekt.przekroj);
  const prety = rozmiescPrety(projekt, geometria);
  const sekcje = podzielNaSekcje(projekt, geometria, prety, L);
  const x = siatkaStacji(projekt, sekcje, L);
  return {
    projekt,
    geometria,
    beton: betonPo28Dniach || zBadan ? beton28 : betonWWieku(beton28, projekt.srodowisko.wiekObciazenia, cement),
    beton28,
    pelzanieNieliniowe: !pelzanieLiniowe,
    stal: stalGatunku(projekt.materialy.stalPodluzna),
    stalStrzemion: stalGatunku(projekt.materialy.stalStrzemion),
    prety,
    sekcje,
    x,
    sekcjaStacji: przypiszSekcje(x, sekcje),
    przestrzen: przestrzenBelki(projekt),
  };
}

function podzielNaSekcje(projekt: Projekt, { srodniki, otwor }: Geometria, prety: PretWPrzekroju[][], L: number): Sekcja[] {
  const { prety: grupy, strzemiona } = projekt.zbrojenie;
  const granice = posortowaneRozne([0, L, ...[...grupy, ...strzemiona].flatMap((g) => [g.odX, g.doX])], L);
  return granice.slice(0, -1).map((odX, indeks) => {
    const doX = granice[indeks + 1]!;
    const srodek = (odX + doX) / 2;
    const zawiera = (g: { odX: number; doX: number }) => g.odX <= srodek && srodek <= g.doX;
    const indeksStrefy = strzemiona.findIndex(zawiera);
    const strefa = strzemiona[indeksStrefy];
    return {
      indeks,
      odX,
      doX,
      prety: grupy.flatMap((g, i) => (zawiera(g) ? prety[i]! : [])),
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
    };
  });
}

/** Siatka równomierna plus wszystkie miejsca charakterystyczne. Miejsca skoku występują dwa razy. */
function siatkaStacji(projekt: Projekt, sekcje: Sekcja[], L: number): Tablica {
  const skoki: number[] = sekcje.slice(1).map((s) => s.odX);
  const zalamania: number[] = [];
  for (const p of projekt.belka.podpory) skoki.push(p.x);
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
