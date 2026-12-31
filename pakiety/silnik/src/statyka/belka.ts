/**
 * Statyka belki: siły wewnętrzne, ugięcia i reakcje od każdego obciążenia osobno, w fazie I.
 *
 * Siły w stacjach podwojonych: pierwszy element to wartość z lewej, drugi z prawej. Na końcach belki wartości są
 * wewnętrzne, więc V przy podporze skrajnej to reakcja, a nie zero.
 */
import type { PoprawkaPrzypadku } from '../sgu/po-rysach.ts';
import { ID_CIEZARU_WLASNEGO, ID_OSIADANIA } from '../dane/oddzialywania.ts';
import { element } from '../krotki.ts';
import { zaokraglijX, type Model } from '../model.ts';
import { sinCos } from '../przekroj/kat.ts';
import { obrotBelki, skladowe, type Plaszczyzna } from '../przekroj/kierunek.ts';
import type { IdOddzialywania, Obciazenie } from '../schemat.ts';
import type { Reakcja, RuchPodpor, SilyWewnetrzne, Tablica } from '../wyniki.ts';
import { dodajLiniowe, dodajMoment, dodajMomentRozlozony, dodajSile, domknij, nowePole, pulaTablic, type Pole } from './pole.ts';
import { podatnoscNaScinanie } from '../tarcza/czesci.ts';
import {
  blad, ostatniaStacja, pierwszaStacja, podzialSkrecania, podzialWzdluz, podzialZginania, podzialZginaniaWBok, skokWMiejscu,
  type Podzial, type Wezel, type WynikStatyki,
} from './uklad.ts';
import { silaPodluzna } from './wzdluz.ts';
import { przygotujZgodnosc, uzgodnij, type Zgodnosc } from './zgodnosc.ts';

export type { BladStatyki, WynikStatyki } from './uklad.ts';

/** Współczynnik rozszerzalności cieplnej betonu wg 3.1.3(5), 1/°C. */
const ALFA_T = 10e-6;

export interface StanSprezysty {
  sily: SilyWewnetrzne;
  /** mm. */
  ugiecie: Tablica;
  /** W bok, mm. Brak = belka nie wygina się w bok. */
  ugiecieBok?: Tablica | null;
  /**
   * Po jednej na podporę, w kolejności z projektu. R dodatnia w górę, T przeciwna do dodatniego obciążenia skręcającego.
   * M ma znak jak obciążenie momentem: to skok wykresu M przy przejściu przez podporę w prawo.
   */
  reakcje: Reakcja[];
}

export interface PochodzenieZUkladu {
  nazwaSchematu: string;
  pret: string | null;
  przechyl: string | null;
}

export type CiagleKonce = readonly [poczatek: boolean, koniec: boolean];

export interface Przypadek extends StanSprezysty {
  /** Id obciążenia z projektu albo `ID_CIEZARU_WLASNEGO` lub `ID_OSIADANIA`. */
  idObciazenia: string;
  dzialanie: IdOddzialywania;
  osiadanie?: true;
  /** Numer części belki między podporami, od lewej, licząc wsporniki. null = działa na całą belkę naraz. */
  przeslo: number | null;
  /**
   * Położenie pierwszej osi w przejeździe, m. null = obciążenie tam, gdzie je położono.
   * Przypadki jednego pojazdu wykluczają się: w kombinacji działa najwyżej jeden z nich.
   */
  polozenie: number | null;
  /**
   * Obciążenie, które działa w obie strony, np. wiatr: 1 = tak, jak je wpisano, -1 = przeciwnie. Przypadki o różnych zwrotach się wykluczają.
   * Brak = działa tylko w jedną stronę.
   */
  zwrot?: 1 | -1;
  /**
   * Schematy z tą samą grupą wykluczają się, jak trzy układy śniegu na jednym dachu. Działa najwyżej jeden i zawsze w całości.
   * Brak = o obciążeniu kombinacja decyduje osobno.
   */
  grupa?: string;
  /**
   * Ta sama konstrukcja policzona inaczej, na przykład krzywa w prawo. W jednym układzie działają tylko przypadki jednej wersji. Pierwsza
   * na liście jest podstawowa i tylko ją bierze użytkowalność. Brak = przypadek należy do każdej wersji.
   */
  wersja?: string;
  pozaDachem?: true;
  zUkladu?: PochodzenieZUkladu;
  poRysach?: PoprawkaPrzypadku;
  ciagleKonce?: CiagleKonce;
  /** Poprzedni przypadek na liście z siłami w bok i skręcaniem o przeciwnych znakach, a zginanie w pionie ma ten sam. Pozwala przejść oba naraz. */
  lustro?: true;
}

/**
 * Każde obciążenie osobno, przy stałym EI przekroju betonowego. Zmienne są podzielone na przęsła, stałe działają w całości.
 * Pierwszy jest zawsze ciężar własny (zerowy, gdy wyłączony), więc lista nigdy nie jest pusta.
 */
export function przypadkiPodstawowe(model: Model): WynikStatyki<Przypadek[]> {
  const uklad = zbudujUklad(model);
  if (!uklad.ok) return uklad;
  // MPa·mm⁴ na kNm².
  const EI = model.beton.Ecm * model.geometria.I * 1e-9;
  const rozwiaz = solver(model, uklad.wartosc, new Float64Array(model.x.length).fill(1 / EI));
  const { definicje } = uklad.wartosc;
  const stany: StanSprezysty[] = [];
  const nowa = pulaTablic(model.x.length);
  definicje.forEach((d, k) => {
    const tyle = d.zaOsia && wSrodkuPrzesel(model, uklad.wartosc, d) ? d.zaOsia : 0;
    if (tyle > 0) stany.push(zaOsiami(model, stany[k - tyle]!, d, d.lustro ? stany[k - 1]!.sily.V : null, nowa));
    else stany.push(d.lustro ? lustrzany(stany[k - 1]!, nowa) : rozwiaz([d], [1]));
  });
  return {
    ok: true,
    wartosc: definicje.map(({ idObciazenia, dzialanie, przeslo, polozenie, zwrot, lustro, osiadanie }, k) => {
      const { sily, ugiecie, ugiecieBok, reakcje } = stany[k]!;
      const p: Przypadek = { idObciazenia, dzialanie, przeslo, polozenie, sily, ugiecie, reakcje };
      if (ugiecieBok !== undefined) p.ugiecieBok = ugiecieBok;
      if (zwrot) p.zwrot = zwrot;

      if (osiadanie) p.osiadanie = osiadanie;
      if (lustro) p.lustro = lustro;
      return p;
    }),
  };
}

/**
 * Czy siłę poprzeczną za osiami da się odczytać z tej przed nimi. Każda oś musi stać w stacji: oś spomiędzy stacji skacze zawsze w tym samym
 * miejscu, więc zmieniałaby przekrój pod sąsiednią. I w środku przęsła, bo nad podporą skok przechodzi z jednego przęsła do drugiego.
 */
function wSrodkuPrzesel({ x }: Model, { zginanie, skrecanie, bok }: Uklad, { skladniki }: Definicja): boolean {
  return skladniki.every((s) => s.typ !== 'sila' || (x[s.skok - 1] === s.a && [zginanie, skrecanie, bok].every((podzial) =>
    !podzial || (podzial.miejsceSkoku[s.skok]! >= 0 && podzial.miejsceSkoku[s.skok - 1]! >= 0))));
}

/**
 * Pojazd stoi w tym samym miejscu, tylko przekroje pod osiami patrzą na nie z drugiej strony. Momenty, ugięcia i reakcje zostają te same,
 * a siła poprzeczna i skręcanie są pod osią takie jak tuż przed nią, bo między osiami się nie zmieniają.
 * @param V gotowa siła w pionie z lustrzanego przypadku
 */
function zaOsiami({ x }: Model, stan: StanSprezysty, { skladniki }: Definicja, V: Tablica | null, nowa: () => Tablica): StanSprezysty {
  const przesun = (t: Tablica): Tablica => {
    const wynik = nowa();
    wynik.set(t);
    for (const s of skladniki) {
      if (s.typ !== 'sila') continue;
      // Skok jest teraz za ostatnią stacją w miejscu osi, a w siatce te miejsca bywają podwojone.
      let i = s.skok - 1;
      while (x[i - 1] === x[i]) i--;
      for (let k = i; k < s.skok; k++) wynik[k] = t[i - 1]!;
    }
    return wynik;
  };
  const { bok } = stan.sily;
  return { ...stan, sily: { ...stan.sily, V: V ?? przesun(stan.sily.V), T: przesun(stan.sily.T), ...(bok !== undefined && { bok: bok && { ...bok, V: przesun(bok.V) } }) } };
}

/** Siły policzone przez ramę, do której belka należy, a bez nich własne. */
export const silyBelki = (model: Model, zUkladu?: readonly Przypadek[]): WynikStatyki<Przypadek[]> => (zUkladu ? { ok: true, wartosc: [...zUkladu] } : przypadkiPodstawowe(model));

/** Przypadki belki, o której już wiadomo, że da się ją policzyć. */
export function przypadkiBelki(model: Model): Przypadek[] {
  const statyka = przypadkiPodstawowe(model);
  if (!statyka.ok) throw new Error(statyka.blad.opis);
  return statyka.wartosc;
}

/** Ten sam stan z siłami w bok i skręcaniem w przeciwną stronę. Zginanie w pionie zostaje, więc korzysta z tych samych tablic. */
function lustrzany({ sily, ugiecie, ugiecieBok, reakcje }: StanSprezysty, nowa: () => Tablica): StanSprezysty {
  const minus = (t: Tablica): Tablica => {
    const wynik = nowa();
    for (let i = 0; i < t.length; i++) wynik[i] = -t[i]!;
    return wynik;
  };
  const { bok } = sily;
  return {
    sily: {
      ...sily, T: minus(sily.T),
      bok: bok ? { M: minus(bok.M), V: minus(bok.V), ...(bok.podatne && { podatne: { przesuw: bok.podatne.przesuw.map((v) => -v), obrot: bok.podatne.obrot.map((v) => -v) } }) } : null,
    },
    ugiecie, ugiecieBok: ugiecieBok ? minus(ugiecieBok) : null,
    reakcje: reakcje.map((r) => ({ ...r, T: -r.T, bok: r.bok ? { R: -r.bok.R, M: -r.bok.M } : null })),
  };
}

/**
 * Przypadki do sprawdzenia równowagi (EQU): także obciążenia stałe podzielone na przęsła, bo norma każe tu traktować część,
 * która unosi, i część, która dociska, jak dwa osobne obciążenia (EN 1990, 6.4.3.1(4)). Linia wpływu reakcji zmienia znak
 * tylko w podporach, więc podział na przęsła jest dokładny.
 * @param przypadki z `przypadkiPodstawowe`. Zmienne są już podzielone, więc przechodzą bez liczenia.
 */
export function przypadkiRownowagi(model: Model, przypadki: readonly Przypadek[]): readonly Przypadek[] {
  const podzial = podzialZginania(model);
  if (!podzial.ok || podzial.wartosc.przesla.length === 1) return przypadki;
  const uklad = zbudujUklad(model);
  if (!uklad.ok) return przypadki;
  const { zginanie, definicje } = uklad.wartosc;
  const EI = model.beton.Ecm * model.geometria.I * 1e-9;
  const rozwiaz = solver(model, uklad.wartosc, new Float64Array(model.x.length).fill(1 / EI));
  return definicje.flatMap((d, k): Przypadek[] => {
    if (d.dzialanie !== 'G' || d.osiadanie) return [przypadki[k]!];
    return zginanie.przesla.flatMap((_, przeslo): Przypadek[] => {
      const czesc = wPrzesle(zginanie, przeslo, d);
      if (pusta(czesc)) return [];
      // Każda część ma własny identyfikator, więc kombinacja decyduje o niej osobno.
      return [{ ...przypadki[k]!, idObciazenia: `${d.idObciazenia}/${przeslo}`, przeslo, ...rozwiaz([czesc], [1]) }];
    });
  });
}

/**
 * Jeden układ obciążeń przy dowolnym rozkładzie sztywności.
 * @param wspolczynniki mnożnik każdego przypadku, kolejność z `przypadkiPodstawowe`
 * @param EI sztywność w stacjach, kNm², dodatnia
 */
export function rozwiazZeSztywnoscia(model: Model, wspolczynniki: ArrayLike<number>, EI: Tablica): WynikStatyki<StanSprezysty> {
  const uklad = zbudujUklad(model);
  if (!uklad.ok) return uklad;
  return { ok: true, wartosc: solver(model, uklad.wartosc, EI.map((v) => 1 / v))(uklad.wartosc.definicje, wspolczynniki) };
}

/**
 * Ugięcie (mm) z krzywizny (1/m) przy podporach z projektu. Krzywizna między stacjami jest liniowa.
 *
 * W belce statycznie niewyznaczalnej krzywizna policzona niezależnie w każdym przekroju zwykle nie pasuje do podpór.
 * Wtedy dochodzi najmniejsza w sensie kwadratów krzywizna od momentów podporowych, która tę zgodność przywraca.
 * Ruch sztywny, którego podpory nie blokują, jest zerowy.
 * @param mnoznikOsiadan udział osiadań podpór z projektu
 * @param podatne o ile ugięły się podpory sprężyste. Brak = wcale
 */
export function calkujKrzywizne(model: Model, krzywizna: Tablica, mnoznikOsiadan = 1, plaszczyzna: Plaszczyzna = 'pion', podatne?: RuchPodpor): Tablica {
  const podzial = podzialDoCalkowania(model, plaszczyzna);
  const n = model.x.length;
  const zera = new Float64Array(n);
  const w = new Float64Array(n);
  // Podpora sprężysta stoi już tam, gdzie ją wcisnęła reakcja, więc od tej chwili liczy się jak sztywna.
  const { osiadania, obroty } = ruchWezlow(model, podzial, mnoznikOsiadan, plaszczyzna, podatne);
  uzgodnij(przygotujZgodnosc(usztywnij(podzial), { x: model.x, podatnosc: new Float64Array(n).fill(1), naScinanie: 0 }), {
    M: krzywizna.slice(), V: new Float64Array(n), qa: zera, qb: zera, wymuszona: 0,
    momentyKoncow: new Float64Array(2 * podzial.odcinki.length), osiadania, obroty,
  }, w);
  return naMilimetry(w);
}

/** Ten sam podział z podporami sprężystymi zamienionymi na sztywne. */
export const usztywnij = (podzial: Podzial): Podzial => (!podzial.ogolny ? podzial : {
  ...podzial, wezly: podzial.wezly.map((w) => ({ ...w, sztywnosc: w.sztywnosc > 0 ? Infinity : 0, sztywnoscObrotu: w.sztywnoscObrotu > 0 ? Infinity : 0 })),
});

/** Krzywizna przekroju, 1/m, i jej przyrost na 1 kNm przy momencie `M`, kNm. */
export type PrawoKrzywizny = (stacja: number, M: number) => { krzywizna: number; podatnosc: number };

/** Najwyżej tyle razy poprawiamy momenty nad podporami. Dopóki rysy się nie zmieniają, krzywizna jest liniowa, więc zwykle wystarczają dwa razy. */
const POPRAWKI = 4;
/** Kończymy, gdy poprawka jest mniejsza niż ta część największego momentu. */
const DOKLADNOSC_POPRAWKI = 2e-3;

const wzrostPodatnosci = ({ beton: { Ecm }, geometria: { I } }: Model, podatnosc: Tablica): number => {
  const najsztywniej = podatnosc.reduce((naj, f) => (f > 0 ? Math.min(naj, f) : naj), Infinity);

  return Number.isFinite(najsztywniej) ? Math.max(1, najsztywniej * Ecm * I * 1e-9) : 1;
};

/**
 * Ugięcie belki zarysowanej, mm. Momenty `M` policzono dla stałej sztywności, a zarysowane odcinki są bardziej podatne, więc krzywizna od nich
 * nie pasuje do podpór. W belce ciągłej momenty nad podporami zmieniają się wtedy o tyle, żeby belka znów leżała na wszystkich, a
 * każdy odcinek wygina się od tej zmiany według własnej podatności. `przekroje` to krzywizny i podatności przy momentach `M`.
 */
export function przygotujUgiecie(
  model: Model, plaszczyzna: Plaszczyzna = 'pion',
): (M: Tablica, przekroje: { krzywizna: Tablica; podatnosc: Tablica }, prawo: PrawoKrzywizny, podatne?: RuchPodpor) => Tablica {
  const podzial = podzialDoCalkowania(model, plaszczyzna);
  const { x } = model;
  const n = x.length;
  const zera = new Float64Array(n);
  const naScinanie = podatnoscNaScinanie(model, plaszczyzna);
  const wyznaczalna = przygotujZgodnosc(podzial, { x, podatnosc: new Float64Array(n).fill(1), naScinanie }).nadliczbowe === 0;

  const samoSciecie = (M: Tablica, zPelzaniem: number): Tablica => {
    const w = new Float64Array(n);
    uzgodnij(przygotujZgodnosc(usztywnij(podzial), { x, podatnosc: zera, naScinanie: zPelzaniem }), {
      M: M.slice(), V: new Float64Array(n), qa: zera, qb: zera, wymuszona: 0, momentyKoncow: new Float64Array(2 * podzial.odcinki.length), osiadania: new Float64Array(podzial.wezly.length),
    }, w);

    return naMilimetry(w);
  };

  return (M, { krzywizna, podatnosc }, prawo, podatne) => {
    const zPelzaniem = naScinanie * wzrostPodatnosci(model, podatnosc);

    if (wyznaczalna) {
      const zgiecie = calkujKrzywizne(model, krzywizna, 1, plaszczyzna, podatne);

      if (naScinanie === 0) return zgiecie;
      const sciecie = samoSciecie(M, zPelzaniem);

      return zgiecie.map((v, i) => v + element(sciecie, i));
    }

    const { osiadania, obroty } = ruchWezlow(model, podzial, 1, plaszczyzna, podatne);
    const w = new Float64Array(n);
    const moment = M.slice();
    const prog = DOKLADNOSC_POPRAWKI * M.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    let krok = 1;
    let poprzednia: Tablica | null = null;
    for (let k = 0; k < POPRAWKI; k++) {
      const f = k === 0 ? podatnosc : new Float64Array(n);
      const doZgodnosci = new Float64Array(n);
      for (let i = 0; i < n; i++) {
        if (k === 0) doZgodnosci[i] = krzywizna[i]! / f[i]!;
        else {
          const q = prawo(i, moment[i]!);
          f[i] = q.podatnosc;
          doZgodnosci[i] = q.krzywizna / q.podatnosc;
        }
      }
      const poprawka = doZgodnosci.map((v) => -v);
      const V = new Float64Array(n);
      uzgodnij(przygotujZgodnosc(podzial, { x, podatnosc: f, naScinanie: zPelzaniem }), {
        M: doZgodnosci, V, qa: zera, qb: zera, wymuszona: 0, momentyKoncow: new Float64Array(2 * podzial.odcinki.length), osiadania, obroty,
      }, w);
      let [najwieksza, zPoprzednia] = [0, 0];
      for (let i = 0; i < n; i++) {
        poprawka[i]! += doZgodnosci[i]!;
        najwieksza = Math.max(najwieksza, Math.abs(poprawka[i]!));
        zPoprzednia += poprawka[i]! * (poprzednia?.[i] ?? 0);
      }
      if (najwieksza <= prog) break;
      // Tam, gdzie moment zmienia znak, skurcz wygina belkę skokiem w drugą stronę i poprawka potrafi wracać. Wtedy idziemy o połowę bliżej.
      if (zPoprzednia < 0) krok /= 2;
      for (let i = 0; i < n; i++) moment[i]! += krok * poprawka[i]!;
      // Zmieniony moment inaczej dociska podpory sprężyste, więc następne przybliżenie zaczyna się od ich nowego położenia.
      if (podatne) podzial.wezly.forEach((wezel, nr) => {
        const ruch = ruchPodpory(wezel, skok(V, wezel), skok(poprawka, wezel));
        osiadania[nr]! += krok * ruch.przesuw;
        obroty[nr]! += krok * ruch.obrot;
      });
      poprzednia = poprawka;
    }
    return naMilimetry(w);
  };
}

// --- Obciążenia ---

/** Najprostsze działania na belkę, na które rozkłada się każde obciążenie projektu. */
type Skladnik =
  | { typ: 'sila' | 'skret'; skok: number; a: number; wartosc: number }
  | { typ: 'moment'; skok: number; wartosc: number }
  | { typ: 'liniowe' | 'skretLiniowy' | 'momentRozlozony'; od: number; do: number; x0: number; q0: number; nachylenie: number }
  | { typ: 'krzywizna'; wartosc: number }
  | { typ: 'osiadanie' };

/** Działanie na belkę rozłożone na kierunki. */
interface Kierunki {
  /** W pionie, razem ze skręcaniem. */
  skladniki: Skladnik[];
  /** W bok. */
  bok?: Skladnik[];
  /** Wzdłuż belki, dodatnie w prawo. */
  wzdluz?: Skladnik[];
  /** Swobodne wydłużenie całej belki, bezwymiarowe. */
  wydluzenie?: number;
}

interface Definicja extends Kierunki {
  idObciazenia: string;
  dzialanie: IdOddzialywania;
  osiadanie?: true;
  przeslo: number | null;
  polozenie: number | null;
  zwrot?: 1 | -1;
  /** Poprzednia definicja z siłami w bok i skręcaniem w przeciwną stronę, więc jej wynik wystarczy odbić. */
  lustro?: true;
  /** O tyle definicji wcześniej jest to samo ustawienie pojazdu z siłą skaczącą przed przekrojami pod osiami. Tu skacze za nimi. */
  zaOsia?: number;
}

interface Uklad {
  zginanie: Podzial;
  /** null tylko wtedy, gdy żadne obciążenie nie skręca. */
  skrecanie: Podzial | null;
  /** null = belka nie zgina się w bok. */
  bok: Podzial | null;
  /** null = nic nie działa wzdłuż belki. */
  wzdluz: Podzial | null;
  definicje: Definicja[];
}

function zbudujUklad(model: Model): WynikStatyki<Uklad> {
  const zginanie = podzialZginania(model);
  if (!zginanie.ok) return zginanie;
  const definicje = zdefiniujPrzypadki(model, zginanie.wartosc);
  const skrecanie = podzialSkrecania(model);
  const skrecajace = definicje.filter((d) => d.skladniki.some(skreca));
  if (!skrecanie && skrecajace.length > 0) {
    const nazwy = model.projekt.obciazenia.filter((o) => skrecajace.some((d) => d.idObciazenia === o.id)).map((o) => `„${o.nazwa}”`);
    return blad({
      rodzaj: 'brakPodporySkretnej',
      idObciazen: [...new Set(skrecajace.map((d) => d.idObciazenia))],
      opis: `Belka skręca się od obciążeń: ${nazwy.join(', ')}, a żadna podpora nie blokuje obrotu wokół jej osi. Zaznacz blokadę skręcania przy podporze albo usuń mimośród.`,
    });
  }
  const bok = model.przestrzen?.bok ? podzialZginaniaWBok(model) : null;
  if (bok && !bok.ok) return bok;
  const wzdluz = model.przestrzen?.N ? podzialWzdluz(model) : null;
  if (wzdluz && !wzdluz.ok) return wzdluz;
  return { ok: true, wartosc: { zginanie: zginanie.wartosc, skrecanie, bok: bok?.wartosc ?? null, wzdluz: wzdluz?.wartosc ?? null, definicje } };
}

const skupione = (s: Skladnik): boolean => s.typ === 'sila' || s.typ === 'skret' || s.typ === 'moment';

const skreca = (s: Skladnik): boolean =>
  (s.typ === 'skret' && s.wartosc !== 0) || (s.typ === 'skretLiniowy' && (s.q0 !== 0 || s.nachylenie !== 0));

function ciezarWlasny(model: Model): Kierunki {
  const { x: stacje, projekt, geometria } = model;
  const ciezar = projekt.ciezarWlasny ? geometria.A * 1e-6 * projekt.materialy.ciezar : 0;
  const calaBelka = { od: 0, do: stacje.length - 1, x0: 0, nachylenie: 0 };
  const wObrocie = kierunkiCiezaru(model);
  return {
    skladniki: [
      { typ: 'liniowe', ...calaBelka, q0: ciezar * wObrocie.pion },
      ...(wObrocie.skret === 0 ? [] : [{ typ: 'skretLiniowy' as const, ...calaBelka, q0: ciezar * wObrocie.skret }]),
    ],
    ...(wObrocie.bok !== 0 && { bok: [{ typ: 'liniowe', ...calaBelka, q0: ciezar * wObrocie.bok }] }),
  };
}

function zdefiniujPrzypadki(model: Model, podzial: Podzial): Definicja[] {
  const { x: stacje, projekt } = model;
  const wObrocie = kierunkiCiezaru(model);
  const definicje: Definicja[] = [{ idObciazenia: ID_CIEZARU_WLASNEGO, dzialanie: 'G', przeslo: null, polozenie: null, ...ciezarWlasny(model) }];
  if (projekt.belka.podpory.some((p) => p.osiadanie !== 0)) {
    definicje.push({
      idObciazenia: ID_OSIADANIA, dzialanie: 'G', osiadanie: true, przeslo: null, polozenie: null, skladniki: [{ typ: 'osiadanie' }],
      ...(wObrocie.bok !== 0 && { bok: [{ typ: 'osiadanie' }] }),
    });
  }
  for (const o of projekt.obciazenia) {
    const wspolne = { idObciazenia: o.id, dzialanie: o.dzialanie, polozenie: null };
    for (const wZwrocie of wObieStrony(model, o)) {
      if (o.dzialanie === 'G' || o.rodzaj === 'pojazd' || o.rodzaj === 'temperatura') {
        definicje.push({ ...wspolne, przeslo: null, ...wZwrocie });
      } else {
        const wPrzeslach = podzial.przesla.map((_, przeslo) => ({ ...wspolne, przeslo, ...wPrzesle(podzial, przeslo, wZwrocie) }));
        const niepuste = wPrzeslach.filter((d) => !pusta(d));
        // Obciążenie w całości poza belką nie działa, ale zostaje na liście jako przypadek zerowy.
        definicje.push(...(niepuste.length > 0 ? niepuste : wPrzeslach.slice(0, 1)));
      }
    }
    if (o.rodzaj === 'pojazd' && o.przejazd) {
      const rozloz = kierunkiPojazdu(model, o);
      for (const { polozenie, skladniki: osie, zaOsia } of przejazd(stacje, o.osie)) {
        const zwroty = rozloz(osie);
        for (const wZwrocie of zwroty) definicje.push({ ...wspolne, przeslo: null, polozenie, ...wZwrocie, ...(zaOsia && { zaOsia: zwroty.length }) });
      }
    }
  }
  return definicje;
}

/** Jedno działanie na oś belki, tak jak na kartce: siła i moment w punkcie, obciążenie i moment na odcinku. Znaki jak w projekcie, `wzdluz` dodatnie w prawo. */
export type ObciazenieProste = { idObciazenia: string; kierunek: 'pion' | 'wzdluz' } & (
  | { typ: 'sila' | 'moment'; x: number; wartosc: number }
  | { typ: 'liniowe' | 'momentRozlozony'; x1: number; x2: number; q1: number; q2: number }
);

/** Obciążenia jak położone, bez współczynników, razem z ciężarem własnym. To te same, z których powstaje stan `teraz`. */
export function obciazeniaPolozone(model: Model): ObciazenieProste[] {
  const { x } = model;
  const proste = (idObciazenia: string, kierunek: ObciazenieProste['kierunek'], s: Skladnik): ObciazenieProste[] => {
    switch (s.typ) {
      case 'sila': return s.wartosc === 0 ? [] : [{ idObciazenia, kierunek, typ: s.typ, x: s.a, wartosc: s.wartosc }];
      case 'moment': return s.wartosc === 0 ? [] : [{ idObciazenia, kierunek, typ: s.typ, x: x[Math.min(s.skok, x.length - 1)]!, wartosc: s.wartosc }];
      case 'liniowe':
      case 'momentRozlozony': {
        const [x1, x2] = [x[s.od]!, x[s.do]!];
        const q = (w: number) => s.q0 + s.nachylenie * (w - s.x0);
        return s.q0 === 0 && s.nachylenie === 0 ? [] : [{ idObciazenia, kierunek, typ: s.typ, x1, x2, q1: q(x1), q2: q(x2) }];
      }
      case 'skret':
      case 'skretLiniowy':
      case 'krzywizna':
      case 'osiadanie': return [];
      default: return s satisfies never;
    }
  };
  return [
    { idObciazenia: ID_CIEZARU_WLASNEGO, skladniki: ciezarWlasny(model).skladniki, wzdluz: [] },
    ...model.projekt.obciazenia.map((o) => ({ idObciazenia: o.id, ...wObieStrony(model, o)[0]! })),
  ].flatMap(({ idObciazenia, skladniki, wzdluz = [] }) => [
    ...skladniki.flatMap((s) => proste(idObciazenia, 'pion', s)), ...wzdluz.flatMap((s) => proste(idObciazenia, 'wzdluz', s)),
  ]);
}

type WZwrocie = Kierunki & { zwrot?: 1 | -1; lustro?: true };

/**
 * Obciążenia boczne, które w belce trzymanej przez strop idą prosto w niego: po jednej tablicy na przypadek z `przypadkiPodstawowe`,
 * kN/m i kN w stacjach. null = nic nie pcha belki w bok albo strop jej nie trzyma.
 */
export function silyBoczneNaStrop(model: Model): { q: Tablica[]; P: Tablica[] } | null {
  if (!model.przestrzen?.trzymana) return null;
  const podzial = podzialZginania(model);
  if (!podzial.ok) return null;
  const { x } = model;
  const boczne = zdefiniujPrzypadki({ ...model, przestrzen: { ...model.przestrzen, bok: true } }, podzial.wartosc).map((d) => d.bok ?? []);
  if (boczne.every((lista) => lista.length === 0)) return null;
  const q = boczne.map((lista) => {
    const t = new Float64Array(x.length);
    for (const s of lista) if (s.typ === 'liniowe') for (let i = s.od; i <= s.do; i++) t[i]! += s.q0 + s.nachylenie * (x[i]! - s.x0);
    return t;
  });
  const P = boczne.map((lista) => {
    const t = new Float64Array(x.length);
    for (const s of lista) if (s.typ === 'sila') t[Math.min(s.skok, x.length - 1)]! += s.wartosc;
    return t;
  });
  return { q, P };
}

/** Obciążenie tak, jak je wpisano, a gdy działa w obie strony, także odwrócone. */
function wObieStrony(model: Model, o: Obciazenie): WZwrocie[] {
  if (o.rodzaj === 'pojazd') return kierunkiPojazdu(model, o)(skladnikiObciazenia(model, o));
  const k = model.przestrzen ? rozlozNaKierunki(model, o) : { skladniki: skladnikiObciazenia(model, o) };
  return 'obustronne' in o && o.obustronne ? [{ ...k, zwrot: 1 }, { ...odwroc(k), zwrot: -1 }] : [k];
}

const razy = (s: Skladnik, c: number): Skladnik => {
  switch (s.typ) {
    case 'sila':
    case 'skret':
    case 'moment':
    case 'krzywizna':
      return { ...s, wartosc: s.wartosc * c };
    case 'liniowe':
    case 'skretLiniowy':
    case 'momentRozlozony':
      return { ...s, q0: s.q0 * c, nachylenie: s.nachylenie * c };
    case 'osiadanie':
      return s;
    default:
      return s satisfies never;
  }
};

const odwroc = ({ skladniki, bok, wzdluz }: Kierunki): Kierunki => ({
  skladniki: skladniki.map((s) => razy(s, -1)),
  ...(bok && { bok: bok.map((s) => razy(s, -1)) }), ...(wzdluz && { wzdluz: wzdluz.map((s) => razy(s, -1)) }),
});

/** Część ciężaru w każdym kierunku i jego ramię względem środka ścinania, m. */
function kierunkiCiezaru({ projekt, geometria: g }: Model): { pion: number; bok: number; skret: number } {
  const { pion, bok } = skladowe({}, obrotBelki(projekt));
  return { pion, bok, skret: bok === 0 ? 0 : (bok * (g.yc - g.yScinania)) / 1000 };
}

/**
 * Obciążenie projektu w osiach przekroju. Siły, których linia działania mija środek, dają też momenty: poprzeczne skręcają względem
 * środka ścinania, a podłużna zgina względem środka ciężkości. Siły boczne przejmuje strop, gdy trzyma belkę z boku, ale skręcanie zostaje.
 */
function rozlozNaKierunki(model: Model, o: Exclude<Obciazenie, { rodzaj: 'pojazd' }>): Kierunki {
  const { geometria: g, projekt } = model;
  const plaskie = skladnikiObciazenia(model, o);
  const obrot = obrotBelki(projekt);
  const wBok = model.przestrzen!.bok;
  const niezerowe = (lista: Skladnik[]) => lista.filter((s) => ('wartosc' in s ? s.wartosc !== 0 : !('q0' in s) || s.q0 !== 0 || s.nachylenie !== 0));
  switch (o.rodzaj) {
    case 'sila':
    case 'liniowe': {
      const k = skladowe(o, obrot);
      const [glowny] = plaskie;
      if (!glowny) return { skladniki: [] };
      const e = o.mimosrod / 1000;
      const zPodanaWysokoscia = o.wysokosc !== undefined;
      const skret = k.pion * e + (zPodanaWysokoscia ? (k.bok * (o.wysokosc! - g.yScinania)) / 1000 : 0);
      // Bez wysokości siła podłużna działa w środku ciężkości, przesunięta najwyżej o mimośród.
      const wPionie = zPodanaWysokoscia ? (k.wzdluz * (o.wysokosc! - g.yc)) / 1000 : 0;
      const wPlanie = -k.wzdluz * (zPodanaWysokoscia ? e - g.zc / 1000 : e);
      const jako = (typ: 'skret' | 'moment', c: number): Skladnik => {
        if (glowny.typ === 'sila') return typ === 'skret' ? { ...glowny, typ, wartosc: glowny.wartosc * c } : { typ, skok: glowny.skok, wartosc: glowny.wartosc * c };
        return { ...(razy(glowny, c) as Extract<Skladnik, { q0: number }>), typ: typ === 'skret' ? 'skretLiniowy' : 'momentRozlozony' };
      };
      return {
        skladniki: [razy(glowny, k.pion), jako('skret', skret), ...niezerowe([jako('moment', wPionie)])],
        ...(wBok && { bok: niezerowe([razy(glowny, k.bok), jako('moment', wPlanie)]) }),
        wzdluz: niezerowe([razy(glowny, k.wzdluz)]),
      };
    }
    case 'moment': {
      const [s, c] = sinCos((o.kat ?? 0) - obrot);
      return { skladniki: plaskie.map((q) => razy(q, c)), ...(wBok && { bok: niezerowe(plaskie.map((q) => razy(q, s))) }) };
    }
    case 'temperatura': {
      const { od, do: dokad } = g.szerokoscCalkowita;
      // Cieplejszy przód się wydłuża, tak jak przy dodatnim momencie w bok.
      const wartosc = (ALFA_T * (o.roznicaBok ?? 0)) / ((dokad - od) / 1000);
      return { skladniki: plaskie, ...(wBok && { bok: niezerowe([{ typ: 'krzywizna', wartosc }]) }), wydluzenie: ALFA_T * (o.rownomierna ?? 0) };
    }
    case 'skrecajacy':
    case 'skrecajace_liniowe':
      return { skladniki: plaskie };
    default:
      return o satisfies never;
  }
}

/** Naciski osi i siły poziome suwnicy, te ostatnie na zmianę w obie strony. */
function kierunkiPojazdu(model: Model, o: Extract<Obciazenie, { rodzaj: 'pojazd' }>): (osie: Skladnik[]) => WZwrocie[] {
  if (!model.przestrzen) return (osie) => [{ skladniki: osie }];
  const { geometria: g, projekt } = model;
  const nacisk = skladowe({}, obrotBelki(projekt));
  const poziomo = skladowe({ kat: 90 }, obrotBelki(projekt));
  const H = o.poziome?.H ?? 0;
  const ramie = o.poziome ? (g.h + o.poziome.ramie - g.yScinania) / 1000 : 0;
  // W belce obróconej siła pozioma działa też w pionie przekroju, a w kątowej zginanie w bok wygina belkę także w pionie.
  const tylkoWBok = H !== 0 && poziomo.pion === 0 && nacisk.bok === 0 && g.D === 0;
  return (osie) => (H === 0 ? [undefined] : [1, -1] as const).map((zwrot) => {
    const sily = (kierunek: 'pion' | 'bok') => osie.map((s): Skladnik =>
      (s.typ === 'sila' ? { ...s, wartosc: s.wartosc * nacisk[kierunek] + (zwrot ?? 0) * H * poziomo[kierunek] } : s));
    const wBok = sily('bok');
    const skret = ramie === 0 ? [] : wBok.flatMap((s): Skladnik[] => (s.typ === 'sila' ? [{ ...s, typ: 'skret', wartosc: s.wartosc * ramie }] : []));
    return { skladniki: [...sily('pion'), ...skret], ...(model.przestrzen!.bok && { bok: wBok }), ...(zwrot && { zwrot }), ...(zwrot === -1 && tylkoWBok && { lustro: true }) };
  });
}

const pusta = ({ skladniki, bok = [], wzdluz = [] }: Kierunki): boolean => skladniki.length + bok.length + wzdluz.length === 0;

/** Część działania, która leży w jednym przęśle. */
function wPrzesle<T extends Kierunki>(podzial: Podzial, przeslo: number, k: T): T {
  const czesc = (lista: Skladnik[]) => lista.flatMap((s) => czescWPrzesle(podzial, przeslo, s));
  return { ...k, skladniki: czesc(k.skladniki), ...(k.bok && { bok: czesc(k.bok) }), ...(k.wzdluz && { wzdluz: czesc(k.wzdluz) }) };
}

/** Obciążenie działa tylko tam, gdzie jest belka: część wystająca poza jej koniec odpada. */
function skladnikiObciazenia(model: Model, o: Obciazenie): Skladnik[] {
  const { x: stacje, geometria } = model;
  const L = stacje[stacje.length - 1]!;
  const wMiejscu = (x: number) => {
    const a = zaokraglijX(x);
    return a < 0 || a > L ? null : { skok: skokWMiejscu(stacje, a), a };
  };
  const naOdcinku = (x1: number, x2: number, q1: number, q2: number) => {
    const [x0, xk, q0, qk] = x1 <= x2 ? [zaokraglijX(x1), zaokraglijX(x2), q1, q2] : [zaokraglijX(x2), zaokraglijX(x1), q2, q1];
    if (x0 >= L || x0 === xk) return null;
    return { od: ostatniaStacja(stacje, x0), do: pierwszaStacja(stacje, Math.min(xk, L)), x0, q0, nachylenie: (qk - q0) / (xk - x0) };
  };
  switch (o.rodzaj) {
    case 'sila': {
      const m = wMiejscu(o.x);
      return m ? [{ typ: 'sila', ...m, wartosc: o.P }, { typ: 'skret', ...m, wartosc: (o.P * o.mimosrod) / 1000 }] : [];
    }
    case 'moment': {
      const m = wMiejscu(o.x);
      return m ? [{ typ: 'moment', skok: m.skok, wartosc: o.M }] : [];
    }
    case 'skrecajacy': {
      const m = wMiejscu(o.x);
      return m ? [{ typ: 'skret', ...m, wartosc: o.T }] : [];
    }
    case 'liniowe': {
      const q = naOdcinku(o.x1, o.x2, o.q1, o.q2);
      const e = o.mimosrod / 1000;
      return q ? [{ typ: 'liniowe', ...q }, { typ: 'skretLiniowy', ...q, q0: q.q0 * e, nachylenie: q.nachylenie * e }] : [];
    }
    case 'skrecajace_liniowe': {
      const t = naOdcinku(o.x1, o.x2, o.t1, o.t2);
      return t ? [{ typ: 'skretLiniowy', ...t }] : [];
    }
    case 'pojazd':
      return o.osie.flatMap(({ dx, P }): Skladnik[] => {
        const m = wMiejscu(o.x + dx);
        return m ? [{ typ: 'sila', ...m, wartosc: P }] : [];
      });
    case 'temperatura':
      // Cieplejsza góra wydłuża się i wygina belkę w górę, czyli przeciwnie do dodatniego momentu.
      return [{ typ: 'krzywizna', wartosc: (-ALFA_T * o.roznica) / (geometria.h / 1000) }];
    default:
      return o satisfies never;
  }
}

/** Część składnika działająca w jednym przęśle. Siła dokładnie nad podporą należy do przęsła po jej prawej, na końcu belki po lewej. */
function czescWPrzesle(podzial: Podzial, przeslo: number, s: Skladnik): Skladnik[] {
  switch (s.typ) {
    case 'sila':
    case 'skret':
    case 'moment': {
      const m = podzial.miejsceSkoku[s.skok]!;
      const odcinek = m >= 0 ? m : Math.min(~m, podzial.odcinki.length - 1);
      return podzial.przesloOdcinka[odcinek] === przeslo ? [s] : [];
    }
    case 'liniowe':
    case 'skretLiniowy':
    case 'momentRozlozony': {
      const o = podzial.przesla[przeslo]!;
      const od = Math.max(s.od, o.od);
      const do_ = Math.min(s.do, o.do);
      return od < do_ ? [{ ...s, od, do: do_ }] : [];
    }
    case 'krzywizna':
    case 'osiadanie':
      return [s];
    default:
      return s satisfies never;
  }
}

/** Najwięcej tylu osi prowadzących: najcięższe z nich decydują o obwiedni. */
const MAKS_OSI_PROWADZACYCH = 3;

/**
 * Położenia pojazdu, z których powstaje obwiednia. Moment w przekroju jest największy, gdy stoi nad nim oś,
 * a siła poprzeczna tuż przed osią i tuż za nią, więc każda oś prowadząca staje w każdej stacji po obu jej stronach.
 */
function* przejazd(stacje: Tablica, osie: readonly { dx: number; P: number }[]): Generator<{ polozenie: number; skladniki: Skladnik[]; zaOsia: boolean }> {
  const prowadzace = [...osie].sort((a, b) => b.P - a.P).slice(0, MAKS_OSI_PROWADZACYCH);
  // Gdy odstęp osi to wielokrotność oczka siatki, druga oś prowadząca powtarza ustawienia pierwszej. Takie samo ustawienie niczego nie zmienia.
  const byly = new Set<string>();
  for (const { dx } of prowadzace) {
    for (let i = 0; i < stacje.length; i++) {
      if (stacje[i] === stacje[i - 1]) continue;
      const polozenie = stacje[i]! - dx;
      const ustawienie = osie.map((os) => zaokraglijX(polozenie + os.dx)).join();
      if (byly.has(ustawienie)) continue;
      byly.add(ustawienie);
      for (const zaOsia of [false, true]) {
        const skladniki = osie.flatMap((os): Skladnik[] => {
          const a = zaokraglijX(polozenie + os.dx);
          if (a < 0 || a > stacje[stacje.length - 1]!) return [];
          return [{ typ: 'sila', skok: zaOsia ? ostatniaStacja(stacje, a) + 1 : pierwszaStacja(stacje, a), a, wartosc: os.P }];
        });
        yield { polozenie, skladniki, zaOsia };
      }
    }
  }
}

// --- Rozwiązanie ---

/** Przygotowuje rozkład macierzy i zwraca funkcję, która rozwiązuje kolejne prawe strony. */
function solver(model: Model, uklad: Uklad, podatnosc: Tablica) {
  return uklad.bok || uklad.wzdluz ? solverPrzestrzenny(model, uklad, podatnosc) : solverPlaski(model, uklad, podatnosc);
}

function solverPlaski(model: Model, { zginanie, skrecanie }: Uklad, podatnosc: Tablica) {
  const { x, projekt } = model;
  const zgodnosc: Zgodnosc = przygotujZgodnosc(zginanie, { x, podatnosc, naScinanie: podatnoscNaScinanie(model) });
  const bezOsiadan = new Float64Array(zginanie.wezly.length);

  return (definicje: readonly Definicja[], mnozniki: ArrayLike<number>): StanSprezysty => {
    const pole = nowePole(zginanie, x);
    const poleSkretne = skrecanie && definicje.some((d) => d.skladniki.some(skreca)) ? nowePole(skrecanie, x) : null;
    let wymuszona = 0;
    let osiadania: Float64Array = bezOsiadan;
    const { silaWezla, momentWezla } = pole;
    definicje.forEach((d, i) => {
      const c = mnozniki[i]!;
      if (c === 0) return;
      for (const s of d.skladniki) {
        const w = dodajSkladnik(s, c, pole, poleSkretne);
        if (w === 'osiadanie') osiadania = osiadaniaWezlow(model, zginanie, c);
        else wymuszona += w;
      }
    });
    domknij(pole);
    if (poleSkretne) domknij(poleSkretne);

    const w = new Float64Array(x.length);
    const { M, V, qa, qb } = pole;
    uzgodnij(zgodnosc, { M, V, qa, qb, wymuszona, momentyKoncow: momentyZRownowagi(pole.podzial, M, momentWezla), osiadania, silaWezla, momentWezla }, w);

    const T = poleSkretne?.V ?? new Float64Array(x.length);
    const reakcje: Reakcja[] = projekt.belka.podpory.map((p) => ({ idPodpory: p.id, x: p.x, R: 0, M: 0, T: 0 }));
    dopiszReakcje(pole, M, V, (podpora, R, Mu) => {
      reakcje[podpora]!.R = R;
      if (Mu !== null) reakcje[podpora]!.M = Mu;
    });
    dopiszReakcjeSkretne(poleSkretne, T, reakcje);
    const podatne = ruchPodpor(zginanie, reakcje);
    return { sily: { M, V, T, ...(podatne && { podatne }) }, ugiecie: naMilimetry(w), reakcje };
  };
}

/** Dopisuje działanie do pola. Oddaje krzywiznę, którą ono wymusza, albo informację, że to osiadanie podpór. */
function dodajSkladnik(s: Skladnik, c: number, pole: Pole, poleSkretne: Pole | null): number | 'osiadanie' {
  switch (s.typ) {
    case 'sila': dodajSile(pole, s.skok, s.a, c * s.wartosc); return 0;
    case 'moment': dodajMoment(pole, s.skok, c * s.wartosc); return 0;
    case 'liniowe': dodajLiniowe(pole, s.od, s.do, s.x0, c * s.q0, c * s.nachylenie); return 0;
    case 'momentRozlozony': dodajMomentRozlozony(pole, s.od, s.do, s.x0, c * s.q0, c * s.nachylenie); return 0;
    case 'skret': if (poleSkretne) dodajSile(poleSkretne, s.skok, s.a, c * s.wartosc); return 0;
    case 'skretLiniowy': if (poleSkretne) dodajLiniowe(poleSkretne, s.od, s.do, s.x0, c * s.q0, c * s.nachylenie); return 0;
    case 'krzywizna': return c * s.wartosc;
    case 'osiadanie': return 'osiadanie';
    default: return s satisfies never;
  }
}

function dopiszReakcje(pole: Pole, M: Tablica, V: Tablica, zapisz: (podpora: number, R: number, M: number | null) => void): void {
  pole.podzial.wezly.forEach((wezel, k) => {
    if (wezel.podpora === null) return;
    zapisz(wezel.podpora, wezel.sztywnosc === 0 ? 0 : skok(V, wezel) + pole.silaWezla[k]!, wezel.rodzaj === 'utwierdzenie' ? skok(M, wezel) - pole.momentWezla[k]! : null);
  });
}

/** O ile reakcje `R` i `M` ugięły podporę w tym węźle. */
const ruchPodpory = (w: Pick<Wezel, 'sztywnosc' | 'sztywnoscObrotu'>, R: number, M: number): { przesuw: number; obrot: number } =>
  ({ przesuw: w.sztywnosc > 0 ? R / w.sztywnosc : 0, obrot: w.sztywnoscObrotu > 0 ? -M / w.sztywnoscObrotu : 0 });

/** To samo dla wszystkich podpór. Brak wyniku = wszystkie są sztywne. */
function ruchPodpor({ wezly }: Podzial, reakcje: readonly { R: number; M: number }[]): RuchPodpor | undefined {
  const sprezysty = (k: number) => k > 0 && k < Infinity;
  if (!wezly.some((w) => sprezysty(w.sztywnosc) || sprezysty(w.sztywnoscObrotu))) return undefined;
  const ruch = { przesuw: new Float64Array(reakcje.length), obrot: new Float64Array(reakcje.length) };
  for (const w of wezly) {
    if (w.podpora === null) continue;
    const { R, M } = reakcje[w.podpora]!;
    const r = ruchPodpory(w, R, M);
    [ruch.przesuw[w.podpora], ruch.obrot[w.podpora]] = [r.przesuw, r.obrot];
  }
  return ruch;
}

function dopiszReakcjeSkretne(pole: Pole | null, T: Tablica, reakcje: Reakcja[]): void {
  pole?.podzial.wezly.forEach((wezel, k) => {
    if (wezel.podpora !== null) reakcje[wezel.podpora]!.T = skok(T, wezel) + pole.silaWezla[k]!;
  });
}

/** Tyle razy powtarzamy uzgadnianie obu płaszczyzn. Każde powtórzenie zmniejsza błąd co najmniej o D²/(I·I_bok), czyli zwykle kilka razy. */
const POWTORZENIA_SPRZEZENIA = 200;

/**
 * Zginanie w pionie i w bok, siła podłużna i skręcanie. Każdy kierunek ma własny układ podpór, ale tę samą arytmetykę.
 *
 * W przekroju bez osi symetrii moment w jednej płaszczyźnie wygina belkę też w drugiej: κ = (M·I_bok + M_bok·D)/(E·W), W = I·I_bok - D².
 * Ugięcia są więc zawsze sprzężone, a momenty tylko wtedy, gdy belka jest niewyznaczalna i podpory trzymają ją w bok inaczej niż w pionie.
 * Rozwiązujemy płaszczyzny na zmianę, każdą z momentem z drugiej, aż przestaną się zmieniać.
 */
function solverPrzestrzenny(model: Model, uklad: Uklad, podatnosc: Tablica) {
  const { x, projekt, geometria: { A, I, Ibok, D }, beton: { Ecm, fctm } } = model;
  const n = x.length;
  const wyznacznik = I * Ibok - D * D;
  /** Podatności na zginanie w osi i między osiami względem samego 1/EI w pionie. Bez dewiacji pierwsza to dokładnie 1. */
  const [wPionie, wBokWzgledem, sprzezenie] = D === 0 ? [1, I / Ibok, 0] : [(I * Ibok) / wyznacznik, (I * I) / wyznacznik, (I * D) / wyznacznik];
  const plaszczyzna = (podzial: Podzial, mnoznik: number, ktora: Plaszczyzna) => ({
    podzial, ktora, zgodnosc: przygotujZgodnosc(podzial, { x, podatnosc: mnoznik === 1 ? podatnosc : podatnosc.map((v) => v * mnoznik), naScinanie: podatnoscNaScinanie(model, ktora) }), wplyw: sprzezenie / mnoznik,
  });
  const pion = plaszczyzna(uklad.zginanie, uklad.bok ? wPionie : 1, 'pion');
  const bok = uklad.bok && plaszczyzna(uklad.bok, wBokWzgledem, 'bok');
  // kN na bezwymiarowe wydłużenie.
  const EA = (Ecm * A) / 1000;
  const silaRysujaca = (fctm * A) / 1000;

  const nowa = pulaTablic(n);

  type Kierunek = NonNullable<typeof bok>;
  interface Rozwiazana { pole: Pole; M: Tablica; V: Tablica; w: Tablica; qa: Tablica; qb: Tablica }
  /** @param obok momenty drugiej płaszczyzny, które też wyginają belkę w tej */
  const uzgodnijPlaszczyzne = (p: Kierunek, pole: Pole, wymuszona: number, osiadania: Float64Array, obok: Rozwiazana | null): Rozwiazana => {
    const c = obok ? p.wplyw : 0;
    const zDrugiej = (t: Tablica, d: Tablica) => t.map((v, i) => v + c * d[i]!);
    const momentyKoncow = momentyZRownowagi(p.podzial, pole.M, pole.momentWezla);
    // Bez sprzężenia każdą płaszczyznę liczymy raz, więc pole może oddać własne tablice zamiast kopii.
    const [M, V] = sprzezenie === 0 ? [pole.M, pole.V] : [c === 0 ? pole.M.slice() : zDrugiej(pole.M, obok!.M), pole.V.slice()];
    const [qa, qb] = c === 0 ? [pole.qa, pole.qb] : [zDrugiej(pole.qa, obok!.qa), zDrugiej(pole.qb, obok!.qb)];
    const w = nowa();
    uzgodnij(p.zgodnosc, { M, V, qa, qb, wymuszona, momentyKoncow, osiadania, silaWezla: pole.silaWezla, momentWezla: pole.momentWezla }, w);
    if (c !== 0 && obok) for (let i = 0; i < n; i++) M[i]! -= c * obok.M[i]!;
    return { pole, M, V, w, qa: pole.qa, qb: pole.qb };
  };

  const zera = new Float64Array(n);
  const MSkretne = new Float64Array(n);
  return (definicje: readonly Definicja[], mnozniki: ArrayLike<number>): StanSprezysty => {
    // Same siły skupione nie ruszają obciążenia na elementach, a momentu pola skrętnego nikt nie czyta, więc nie dostają własnych tablic.
    const wspolne = definicje.every((d) => d.skladniki.every(skupione) && (!d.bok || d.bok.every(skupione))) ? { qa: zera, qb: zera } : {};
    const poleSkretne = uklad.skrecanie && definicje.some((d) => d.skladniki.some(skreca)) ? nowePole(uklad.skrecanie, x, { ...wspolne, M: MSkretne.fill(0) }, nowa) : null;
    const zbierz = (p: Kierunek, lista: (d: Definicja) => readonly Skladnik[] | undefined) => {
      const pole = nowePole(p.podzial, x, wspolne, nowa);
      let wymuszona = 0;
      let osiadania: Float64Array = new Float64Array(p.podzial.wezly.length);
      definicje.forEach((d, i) => {
        const c = mnozniki[i]!;
        if (c === 0) return;
        for (const s of lista(d) ?? []) {
          const w = dodajSkladnik(s, c, pole, poleSkretne);
          if (w === 'osiadanie') osiadania = osiadaniaWezlow(model, p.podzial, c, p.ktora);
          else wymuszona += w;
        }
      });
      domknij(pole);
      return { pole, wymuszona, osiadania };
    };
    const dane = zbierz(pion, (d) => d.skladniki);
    if (poleSkretne) domknij(poleSkretne);
    let wPlanie: Rozwiazana | null = null;
    let wPionieGotowe: Rozwiazana;
    if (bok) {
      const daneBok = zbierz(bok, (d) => d.bok);
      const licz = (p: Kierunek, d: typeof dane, obok: Rozwiazana | null) => uzgodnijPlaszczyzne(p, d.pole, d.wymuszona, d.osiadania, obok);
      wPlanie = licz(bok, daneBok, null);
      wPionieGotowe = licz(pion, dane, wPlanie);
      if (sprzezenie !== 0) {
        for (let k = 0; k < POWTORZENIA_SPRZEZENIA; k++) {
          const poprzednie: Rozwiazana = wPionieGotowe;
          wPlanie = licz(bok, daneBok, wPionieGotowe);
          wPionieGotowe = licz(pion, dane, wPlanie);
          const skala = wPionieGotowe.M.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
          if (wPionieGotowe.M.every((v, i) => Math.abs(v - poprzednie.M[i]!) <= 1e-12 * skala)) break;
        }
      }
    } else {
      wPionieGotowe = uzgodnijPlaszczyzne(pion, dane.pole, dane.wymuszona, dane.osiadania, null);
    }

    const T = poleSkretne?.V ?? new Float64Array(n);
    const reakcje: Reakcja[] = projekt.belka.podpory.map((p) => ({
      idPodpory: p.id, x: p.x, R: 0, M: 0, T: 0, bok: bok ? { R: 0, M: 0 } : null, wzdluz: uklad.wzdluz ? 0 : null,
    }));
    dopiszReakcje(wPionieGotowe.pole, wPionieGotowe.M, wPionieGotowe.V, (k, R, M) => Object.assign(reakcje[k]!, { R, M: M ?? 0 }));
    if (wPlanie) dopiszReakcje(wPlanie.pole, wPlanie.M, wPlanie.V, (k, R, M) => { reakcje[k]!.bok = { R, M: M ?? 0 }; });
    dopiszReakcjeSkretne(poleSkretne, T, reakcje);

    const podatne = ruchPodpor(uklad.zginanie, reakcje);
    const podatneWBok = wPlanie && ruchPodpor(wPlanie.pole.podzial, reakcje.map((r) => r.bok!));

    let N: Tablica | null = null;
    if (uklad.wzdluz) {
      const pole = nowePole(uklad.wzdluz, x);
      let wydluzenie = 0;
      definicje.forEach((d, i) => {
        for (const s of d.wzdluz ?? []) dodajSkladnik(s, mnozniki[i]!, pole, null);
        wydluzenie += mnozniki[i]! * (d.wydluzenie ?? 0);
      });
      domknij(pole);
      N = uklad.wzdluz.ogolny ? silaPodluzna(pole, { EA, wydluzenie, silaRysujaca }) : pole.V;
      // Ochłodzona belka między sztywnymi podporami pęka, a wtedy siła już nie rośnie. Ogrzana jest ściskana i granicy nie ma.
      const odTemperatury = Math.min(-EA * wydluzenie, silaRysujaca);
      if (wydluzenie !== 0 && !uklad.wzdluz.ogolny) for (const o of uklad.wzdluz.odcinki) if (o.rodzaj === 'przeslo') for (let i = o.od; i <= o.do; i++) N[i]! += odTemperatury;
      dopiszReakcje(pole, N, N, (k, R) => { reakcje[k]!.wzdluz = R; });
    }
    return {
      sily: {
        M: wPionieGotowe.M, V: wPionieGotowe.V, T, N, bok: wPlanie && { M: wPlanie.M, V: wPlanie.V, ...(podatneWBok && { podatne: podatneWBok }) },
        ...(podatne && { podatne }),
      },
      ugiecie: naMilimetry(wPionieGotowe.w), ugiecieBok: wPlanie && naMilimetry(wPlanie.w), reakcje,
    };
  };
}

/** Momenty na końcach przęseł, które wynikają z równowagi: od wsporników i momentów przyłożonych nad podporami. */
function momentyZRownowagi({ odcinki, wezly }: Podzial, M: Tablica, momentWezla: Float64Array): Float64Array {
  const wynik = new Float64Array(2 * odcinki.length);
  odcinki.forEach((o, k) => {
    if (o.rodzaj !== 'przeslo') return;
    const poprzedni = odcinki[k - 1];
    const nastepny = odcinki[k + 1];
    if (wezly[k]!.rodzaj === 'przegub') {
      wynik[2 * k] = momentWezla[k]! + (poprzedni?.rodzaj === 'wspornikLewy' ? M[poprzedni.do]! : 0);
    }
    if (wezly[k + 1]!.rodzaj === 'przegub' && nastepny?.rodzaj !== 'przeslo') {
      wynik[2 * k + 1] = (nastepny ? M[nastepny.od]! : 0) - momentWezla[k + 1]!;
    }
  });
  return wynik;
}

/** Skok wykresu w węźle: wartość z prawej minus z lewej, poza belką zero. */
const skok = (t: Tablica, w: { lewa: number; prawa: number }): number => (t[w.prawa] ?? 0) - (t[w.lewa] ?? 0);

/** Podpory osiadają pionowo, więc belka obrócona dostaje część osiadania w bok. */
function osiadaniaWezlow(model: Model, podzial: Podzial, mnoznik: number, plaszczyzna: Plaszczyzna = 'pion'): Float64Array {
  const czesc = skladowe({}, obrotBelki(model.projekt))[plaszczyzna];
  return Float64Array.from(podzial.wezly, (w) => (w.podpora === null ? 0 : (mnoznik * czesc * model.projekt.belka.podpory[w.podpora]!.osiadanie) / 1000));
}

/** Położenie węzłów, zanim dojdą obciążenia: osiadanie z projektu i ruch podpór sprężystych. */
function ruchWezlow(model: Model, podzial: Podzial, mnoznik: number, plaszczyzna: Plaszczyzna, podatne: RuchPodpor | undefined): { osiadania: Float64Array; obroty: Float64Array } {
  const osiadania = osiadaniaWezlow(model, podzial, mnoznik, plaszczyzna);
  const obroty = new Float64Array(podzial.wezly.length);
  if (podatne) {
    podzial.wezly.forEach((w, k) => {
      if (w.podpora === null) return;
      osiadania[k]! += podatne.przesuw[w.podpora]!;
      obroty[k] = podatne.obrot[w.podpora]!;
    });
  }
  return { osiadania, obroty };
}

/** Podział belki, o której wiadomo już, że stoi. */
function podzialDoCalkowania(model: Model, plaszczyzna: Plaszczyzna): Podzial {
  const podzial = plaszczyzna === 'pion' ? podzialZginania(model) : podzialZginaniaWBok(model);
  if (!podzial.ok) throw new Error(podzial.blad.opis);
  return podzial.wartosc;
}

function naMilimetry(w: Tablica): Tablica {
  for (let i = 0; i < w.length; i++) w[i]! *= 1000;
  return w;
}
