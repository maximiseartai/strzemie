/**
 * Dokument układu prętów: ramy, kratownicy, rusztu albo belki ciągłej. Jedyne źródło prawdy, wszystko inne jest z niego wyliczane.
 *
 * Jednostki jak w belce: położenie m, wymiary i wysokości w przekroju mm, siły kN, momenty kNm, obciążenie liniowe kN/m, temperatura °C.
 * Przekrój podany liczbami ma jednostki z tablic profili: cm² i cm⁴.
 *
 * Osie: x w prawo, y w górę, z ku patrzącemu, tak jak w belce. Oś pręta biegnie od węzła `od` do węzła `do`. Wysokość jego przekroju leży
 * w płaszczyźnie pionowej, a góra zostaje górą także wtedy, gdy pręt narysowano od prawej. W pręcie pionowym patrzy w lewo.
 */
import {
  LUZ_OSI_M, osiePozaPretem,
  GATUNKI_KONSTRUKCYJNE, GATUNKI_STALI, KLASY_BETONU, KLASY_CEMENTU, KLASY_TABLIC, ODDZIALYWANIA, RODZAJE_KRUSZYWA, TABELA_ODDZIALYWAN, wGranicach, zGrunt, zKsztaltStopy, zObciazenie, zOpcjeStopy, zPrzekroj, zProjekt, zSladAgenta, zWspolczynnikiGruntu, zZbrojenieSlupa, zZestawSilStopy, type IdOddzialywania, type KazdyMaZakres, type RodzajMaterialu, type Wiez,
} from '@strzemie/silnik';
import { zapis } from '@strzemie/silnik/zapis';
import { przekrojDwuteowy, przekrojStalowy } from '@strzemie/stal';
import { z } from 'zod';
import { zUstawieniaKlimatu } from './klimat.ts';
import { rodzajMaterialuPreta } from './material-preta.ts';

const id = z.string().min(1).max(40);



const nazwa = z.string().max(80).optional();

/** Ruchy węzła w osiach globalnych. Kolejność jest taka jak w macierzy. */
export const RUCHY = ['x', 'y', 'z', 'wokolX', 'wokolY', 'wokolZ'] as const;

export type Ruch = (typeof RUCHY)[number];

/** Ruchy końca pręta w jego osiach, w tej samej kolejności. Nazwy jak w belce: `pion` i `obrot` to zginanie w wysokości przekroju. */
export const RUCHY_PRETA = ['wzdluz', 'pion', 'bok', 'skret', 'obrotWBok', 'obrot'] as const;

export type RuchPreta = (typeof RUCHY_PRETA)[number];

/** Które ruchy mają węzły układu z ograniczeniem. */
export const OGRANICZENIA = {
  /** Rama i kratownica w płaszczyźnie rysunku. */
  plaski: ['x', 'y', 'wokolZ'],
  /** Belki w poziomej płaszczyźnie, obciążone z góry. */
  ruszt: ['y', 'wokolX', 'wokolZ'],
} as const satisfies Record<string, readonly Ruch[]>;

/** Ten sam zapis co w `podpory.ts` silnika. */
export const zWiez: z.ZodType<Wiez> = z.union([z.enum(['wolny', 'zablokowany']), z.object({ sztywnosc: wGranicach('sztywnosc') })]);

export const zWiezyWezla = z.object({ x: zWiez, y: zWiez, z: zWiez, wokolX: zWiez, wokolY: zWiez, wokolZ: zWiez });

export type WiezyWezla = z.infer<typeof zWiezyWezla>;

export const zPodporaWezla = z.object({
  /** Sprężyna: kN/m przy przesunięciu, kNm/rad przy obrocie. */
  wiezy: zWiezyWezla,
  /** Podpora obrócona, na przykład wałek na pochyłej ścianie: stopnie wokół osi z, potem y, potem x. Brak = osie globalne. */
  obrot: z.object({ x: wGranicach('kat').optional(), y: wGranicach('kat').optional(), z: wGranicach('kat').optional() }).optional(),
  /** To, czego statyka nie czyta, a potrzebuje element żelbetowy oparty w tym węźle. Znaczenie jak w podporze belki. */
  szerokosc: wGranicach('oparcie').optional(),
  zakotwienie: wGranicach('zakotwienie').optional(),
  kotwa: wGranicach('kotwa').optional(),
});

export type PodporaWezla = z.infer<typeof zPodporaWezla>;

export const zWezel = z.object({ id, x: wGranicach('wUkladzie'), y: wGranicach('wUkladzie'), z: wGranicach('wUkladzie'), podpora: zPodporaWezla.optional() });

export type Wezel = z.infer<typeof zWezel>;

export const zMaterial = z.discriminatedUnion('rodzaj', [
  z.object({
    id,
    rodzaj: z.literal('beton'),
    beton: z.enum(KLASY_BETONU),
    betonZBadan: zProjekt.shape.materialy.shape.betonZBadan,
    /** Największy wymiar kruszywa, mm. */
    kruszywo: wGranicach('kruszywo'),
    rodzajKruszywa: z.enum(RODZAJE_KRUSZYWA).optional(),
    /** kN/m³. */
    ciezar: wGranicach('ciezar'),
    cement: z.enum(KLASY_CEMENTU).optional(),
    /** Wiek w chwili obciążenia, dni. Młodszy beton jest bardziej podatny. Brak = 28. */
    wiek: wGranicach('wiek').optional(),
  }),
  z.object({
    id,
    rodzaj: z.literal('wlasny'),
    nazwa,
    /** Moduł sprężystości, MPa. */
    E: wGranicach('modul'),
    /** Moduł ścinania, MPa. Brak = E/2,6, jak dla stali. */
    G: wGranicach('modul').optional(),
    /** Wydłużenie na stopień, 1/°C. Brak = 1,2·10⁻⁵, jak dla stali. */
    alfaT: wGranicach('rozszerzalnosc').optional(),
    /** kN/m³. Brak = nieważki. */
    ciezar: wGranicach('ciezarWlasny').optional(),
  }),
]);

export type Material = z.infer<typeof zMaterial>;

export const zPrzekrojUkladu = z.discriminatedUnion('rodzaj', [
  z.object({ id, rodzaj: z.literal('ksztalt'), ksztalt: zPrzekroj }),
  /** Pełne koło, na razie tylko dla słupa: belka ma kształty z silnika. mm. */
  z.object({ id, rodzaj: z.literal('kolo'), srednica: wGranicach('wymiar') }),
  z.object({
    id,
    rodzaj: z.literal('wlasny'),
    nazwa,
    /** Pole, cm². */
    A: wGranicach('cechaPrzekroju'),
    /** Moment bezwładności przy zginaniu w wysokości przekroju i w bok, cm⁴. Bez drugiego pręt zgina się w bok tak samo. */
    I: wGranicach('cechaPrzekroju'),
    Ibok: wGranicach('cechaPrzekroju').optional(),
    /** Moment bezwładności na skręcanie, cm⁴. Brak = suma obu poprzednich, jak w rurze okrągłej. */
    J: wGranicach('cechaPrzekroju').optional(),
    /** Pole ścinane przy sile w wysokości przekroju i w bok, cm². Brak = ścinanie pręta nie wygina. */
    Av: wGranicach('cechaPrzekroju').optional(),
    AvBok: wGranicach('cechaPrzekroju').optional(),
    /** Wymiary, mm. Potrzebne tylko do nierównego ogrzania i do rysunku. */
    h: wGranicach('wymiar').optional(),
    b: wGranicach('wymiar').optional(),
  }),
  /** Sztywność podana wprost, jak w zadaniach: typ 1 ma EI, a typ 2 na przykład 1,351 EI. Taki pręt nie potrzebuje materiału. */
  z.object({
    id,
    rodzaj: z.literal('sztywnosc'),
    nazwa,
    /** kNm², w wysokości przekroju i w bok. Bez pierwszej pręt może być tylko prętem kratownicy, bez drugiej obie są równe. */
    EI: wGranicach('sztywnosc').optional(),
    EIbok: wGranicach('sztywnosc').optional(),
    /** kN. Brak = pręt nierozciągliwy. */
    EA: wGranicach('sztywnosc').optional(),
    /** kNm². Brak = EI. */
    GJ: wGranicach('sztywnosc').optional(),
    /** 1/°C. Brak = 1,2·10⁻⁵. */
    alfaT: wGranicach('rozszerzalnosc').optional(),
    /** kN na metr pręta. Brak = nieważki. */
    ciezar: wGranicach('ciezarPreta').optional(),
    h: wGranicach('wymiar').optional(),
    b: wGranicach('wymiar').optional(),
  }),
]);

export type PrzekrojUkladu = z.infer<typeof zPrzekrojUkladu>;

/** Jak koniec pręta jest połączony z węzłem. Brak ruchu na liście = połączony sztywno. `wolny` obrót to przegub. */
const zKoniec = z.partialRecord(z.enum(RUCHY_PRETA), zWiez);

export type KoniecPreta = z.infer<typeof zKoniec>;

export const zPret = z.object({
  id,
  od: id,
  do: id,
  przekroj: id,
  /** Brak tylko przy przekroju, który podaje samą sztywność. */
  material: id.optional(),
  /** Obrót przekroju wokół osi pręta, stopnie, tak jak `belka.obrot`. Brak = 0. */
  obrot: z.number().min(-180).max(180).optional(),
  /** Pręt kratownicy: przegub na obu końcach w każdą stronę. Brak = pręt zginany. */
  praca: z.literal('osiowa').optional(),
  koniecOd: zKoniec.optional(),
  koniecDo: zKoniec.optional(),
});

export type Pret = z.infer<typeof zPret>;

/**
 * Dwa węzły w tym samym miejscu, które przekazują sobie tylko niektóre ruchy. Belki rusztu leżące na sobie mają wspólne samo ugięcie,
 * a obracają się niezależnie. Zwykły przegub jest prostszy: zapisuje się go na końcu pręta.
 */
export const zLacznik = z.object({
  id,
  a: id,
  b: id,
  /** Ruchy wspólne. Sprężyna łączy podatnie. Brak ruchu na liście = węzły nic o sobie nie wiedzą. */
  wiezy: z.partialRecord(z.enum(RUCHY), zWiez),
});

export type Lacznik = z.infer<typeof zLacznik>;

export const KLIMATYCZNE = ['snieg', 'sniegGory', 'wiatr'] as const satisfies readonly IdOddzialywania[];

export type Klimatyczne = (typeof KLIMATYCZNE)[number];

export const jestKlimatyczne = (d: IdOddzialywania): d is Klimatyczne => (KLIMATYCZNE as readonly IdOddzialywania[]).includes(d);

const ZWYKLE = ODDZIALYWANIA.filter((d): d is Exclude<IdOddzialywania, Klimatyczne> => !jestKlimatyczne(d));

const wspolnePrzypadku = {
  id,
  nazwa: z.string().max(80),
  /** Do przypadku należy też ciężar wszystkich prętów. */
  ciezarWlasny: z.boolean().optional(),
  /** Działa też w przeciwną stronę, jak wiatr. */
  obustronny: z.boolean().optional(),
};

const zKlimatu = z.literal(true).optional();

const BEZ_RELACJI = 'nie mówi, czy wyklucza się z innymi układami. Podaj grupę, z której działa jeden naraz, albo dowolnie: true.';

/** Obciążenia działające razem, o których kombinacja decyduje jedną liczbą. */
export const zPrzypadek = z.union([
  z.object({
    ...wspolnePrzypadku,
    dzialanie: z.enum(ZWYKLE),
    /**
     * Schematy z tą samą grupą wykluczają się: działa najwyżej jeden i zawsze w całości, jak trzy układy śniegu na jednym dachu.
     * Brak = przypadek dodaje się do pozostałych, a zmienny dzieli się na rygle i kombinacja bierze te, które szkodzą.
     */
    grupa: id.optional(),
  }),
  z.object({ ...wspolnePrzypadku, dzialanie: z.enum(KLIMATYCZNE), zKlimatu, grupa: id }),
  z.object({ ...wspolnePrzypadku, dzialanie: z.enum(KLIMATYCZNE), zKlimatu, grupa: z.undefined().optional(), dowolnie: z.literal(true) }),
], { error: ({ input }) => {
  const { nazwa: n, id: i, dzialanie } = (input ?? {}) as { nazwa?: string; id?: string; dzialanie?: IdOddzialywania };

  return dzialanie !== undefined && jestKlimatyczne(dzialanie) ? `${n || i || 'Schemat'} ${BEZ_RELACJI}` : undefined;
} });

export type PrzypadekUkladu = z.infer<typeof zPrzypadek>;

export type Relacja = { grupa: string } | { dowolnie: true };

export const JEDEN_NARAZ: Readonly<Record<Klimatyczne, Relacja>> = { snieg: { grupa: 'snieg' }, sniegGory: { grupa: 'snieg' }, wiatr: { grupa: 'wiatr' } };

const WYKLUCZA_SIE_SAMA = 'temperatura' satisfies IdOddzialywania;

export const relacjaNaStart = (d: IdOddzialywania): Relacja => (jestKlimatyczne(d) ? JEDEN_NARAZ[d] : d === WYKLUCZA_SIE_SAMA ? { grupa: d } : { dowolnie: true });

export const relacjaPrzypadku = (p: PrzypadekUkladu): Relacja => (p.grupa === undefined ? { dowolnie: true } : { grupa: p.grupa });

type BezRelacji = Omit<PrzypadekUkladu, 'grupa' | 'dowolnie' | 'dzialanie' | 'zKlimatu'>;

export const jestZKlimatu = (p: PrzypadekUkladu): boolean => 'zKlimatu' in p && p.zKlimatu === true;

export function zRelacja(p: BezRelacji & { grupa?: unknown; dowolnie?: unknown; zKlimatu?: true | undefined }, dzialanie: IdOddzialywania, relacja: Relacja): PrzypadekUkladu {
  const { grupa: _, dowolnie: __, zKlimatu: policzony, ...bez } = p;

  if (jestKlimatyczne(dzialanie)) return { ...bez, dzialanie, ...(policzony && { zKlimatu: policzony }), ...relacja };

  return { ...bez, dzialanie, ...('grupa' in relacja && dzialanie !== 'G' && { grupa: relacja.grupa }) };
}

const zeWspolnych = { id, nazwa, przypadek: id };

/**
 * Pręty po kolei, każdy zaczyna się tam, gdzie kończy się poprzedni. Położenia `x` liczą się wzdłuż całego ciągu od jego początku,
 * więc obciążenie belki ciągłej jest jedno, a wstawiony węzeł niczego w nim nie przesuwa.
 */
const naPretach = {
  ...zeWspolnych,
  prety: z.array(id).min(1).max(200),
};

/** Od czego liczy się `kat` i `pochylenie`: od pionu i osi x całego układu czy od osi pręta. Brak = od pionu. */
const wzgledem = z.enum(['pionu', 'preta']).optional();

const kierunekWezla = {
  /** Stopnie od pionu w dół ku patrzącemu, jak w belce. 180 = w górę. */
  kat: wGranicach('katObciazenia').optional(),
  /** Stopnie w stronę dodatniego x. 90 = poziomo w prawo, -90 = w lewo. */
  pochylenie: wGranicach('pochylenie').optional(),
};

const [zSila, zLiniowe, zMoment, zSkrecajacy, zSkrecajaceLiniowe, zPojazd, zTemperatura] = zObciazenie.options;

const naPrecie = wGranicach('naPrecie');

const odDo = { x1: naPrecie, x2: naPrecie };

const bezBelki = { nazwa: true, dzialanie: true } as const;

const zKierunkiem = { ...bezBelki, obustronne: true } as const;

/** Obciążenia prętów mają te same pola i znaki co obciążenia belki. */
export const zObciazenieUkladu = z.discriminatedUnion('rodzaj', [
  zSila.omit(zKierunkiem).extend({ ...naPretach, x: naPrecie, mimosrod: wGranicach('mimosrod').optional(), wzgledem }),
  zLiniowe.omit(zKierunkiem).extend({
    ...naPretach, ...odDo, mimosrod: wGranicach('mimosrod').optional(), wzgledem,
    /** Wartość na metr rzutu na płaszczyznę prostopadłą do obciążenia, jak śnieg na połaci. Brak = na metr pręta. */
    naRzut: z.boolean().optional(),
  }),
  zMoment.omit(bezBelki).extend({ ...naPretach, x: naPrecie, wzgledem }),
  zSkrecajacy.omit(bezBelki).extend({ ...naPretach, x: naPrecie }),
  zSkrecajaceLiniowe.omit(bezBelki).extend({ ...naPretach, ...odDo }),
  zPojazd.omit(bezBelki).extend(naPretach),
  zTemperatura.omit(bezBelki).extend(naPretach),
  z.object({ ...zeWspolnych, rodzaj: z.literal('silaWezla'), wezel: id, /** kN. */ P: wGranicach('sila'), ...kierunekWezla }),
  z.object({
    ...zeWspolnych,
    rodzaj: z.literal('momentWezla'),
    wezel: id,
    /** kNm, dodatni zgodnie z ruchem wskazówek zegara. */
    M: wGranicach('moment'),
    /** Płaszczyzna momentu, jak w belce: 0 = zgina w płaszczyźnie rysunku, 90 = w bok, a `pochylenie` 90 = wokół osi x. */
    ...kierunekWezla,
  }),
  z.object({
    ...zeWspolnych,
    rodzaj: z.literal('osiadanie'),
    wezel: id,
    /** O ile podpora przesuwa i obraca się sama, mm i mrad, w kierunkach, w których trzyma. W dół to ujemne `y`. */
    ruch: z.partialRecord(z.enum(RUCHY), wGranicach('ruchPodpory')),
  }),
]);

export type ObciazenieUkladu = z.infer<typeof zObciazenieUkladu>;

export type RodzajObciazeniaUkladu = ObciazenieUkladu['rodzaj'];

export const zKombinacja = z.object({ id, nazwa: z.string().max(80), mnozniki: z.record(id, wGranicach('mnoznik')) });

export type Kombinacja = z.infer<typeof zKombinacja>;

const { belka: { shape: belka }, materialy: { shape: materialy }, srodowisko, zbrojenie, pozar, parametry } = zProjekt.shape;

/**
 * Jak składać przypadki całej ramy. Biorą to obwiednia i każdy element, więc nie mogą liczyć z innych kombinacji. Pole, którego nie ma,
 * ma wartość z załącznika krajowego.
 */
export const zObwiednia = parametry.pick({ kombinacja: true, gammaGsup: true, gammaGinf: true, gammaQ: true, ksi: true, szachownica: true }).partial().extend({
  /** Rama krzywa w prawo i w lewo obok prostej: `norma` = θ z 5.2(5), `zajecia` = 1/200 bez zmniejszania. Brak = tylko prosta. */
  przechyl: z.enum(['norma', 'zajecia']).optional(),
});

export type UstawieniaObwiedni = z.infer<typeof zObwiednia>;

/** Belka żelbetowa: ciąg prętów o jednym przekroju i wszystko, czego statyka nie potrzebuje, a potrzebuje norma. */
export const zElementBelka = z.object({
  id,
  nazwa: z.string().max(120).optional(),
  rodzaj: z.literal('belka'),
  prety: naPretach.prety,
  stalPodluzna: materialy.stalPodluzna,
  stalStrzemion: materialy.stalStrzemion,
  srodowisko: srodowisko.omit({ wiekObciazenia: true }),
  /** Położenia prętów i strzemion liczą się wzdłuż ciągu. */
  zbrojenie,
  parametry,
  stezonaZBoku: belka.stezonaZBoku,
  strzalkaOdwrotna: belka.strzalkaOdwrotna,
  przyrostGraniczny: belka.przyrostGraniczny,
  pozar,
});

export type ElementBelka = z.infer<typeof zElementBelka>;

/** Skąd słup bierze długość wyboczeniową w jednej płaszczyźnie. */
const zDlugoscSlupa = z.object({
  /** `tablica` = rys. 5.7, `wezly` = wzory (5.15) i (5.16) z podatności węzłów, `silaKrytyczna` = (5.17). Brak = `wezly`. */
  droga: z.enum(['tablica', 'wezly', 'silaKrytyczna']).optional(),
  /** Długość podana wprost, m. Wygrywa z drogą. */
  l0: wGranicach('dlugoscWyboczeniowa').optional(),
  /** Czy coś poza słupem trzyma jego górę przed przesunięciem. Brak = program poznaje to z układu. */
  stezony: z.boolean().optional(),
});

/** Słup żelbetowy: ciąg prętów o jednym przekroju, prostokątnym albo okrągłym. Słup samodzielny to układ z jednym prętem i siłami na głowicy. */
export const zElementSlup = z.object({
  id,
  nazwa: z.string().max(120).optional(),
  rodzaj: z.literal('slup'),
  prety: naPretach.prety,
  stalPodluzna: materialy.stalPodluzna,
  stalStrzemion: materialy.stalStrzemion,
  srodowisko: srodowisko.omit({ wiekObciazenia: true }),
  parametry,
  zbrojenie: zZbrojenieSlupa,
  /**
   * `norma` = najgorsze układy 6.10 i 6.11b z przypadków. `wpisane` = kombinacje z dokumentu są już obliczeniowe, na przykład N_Ed i M_Ed
   * przepisane z zadania. Brak = `norma`.
   */
  zestawy: z.enum(['norma', 'wpisane']).optional(),
  /** Osobno na wysokości przekroju i w bok. Brak = domyślne w obu. */
  wyboczenie: z.object({ pion: zDlugoscSlupa.optional(), bok: zDlugoscSlupa.optional() }).optional(),
  /** Jaka część sztywności zostaje zarysowanym ryglom, gdy trzymają słup, 5.8.3.2(5). Brak = 0,5. */
  sztywnoscRygli: wGranicach('sztywnoscRygli').optional(),
  /** Wysokość w świetle rygli, m, l we wzorach (5.15) i (5.16). Brak = między węzłami. */
  wSwietle: wGranicach('dlugoscWyboczeniowa').optional(),
  metoda: z.enum(['krzywizna', 'sztywnosc']).optional(),
  /**
   * `mimosrod` = e_i ze wzoru (5.2), `uproszczona` = l₀/400, `przechyl` = siły poziome na całą ramę, 5.2(8).
   * Brak = `przechyl`, gdy ma go obwiednia ramy, a inaczej `mimosrod`.
   */
  imperfekcja: z.enum(['mimosrod', 'uproszczona', 'przechyl']).optional(),
  /** A = 0,7 i B = 1,1 w smukłości granicznej, jak wtedy, gdy zbrojenia jeszcze nie ma. */
  przyblizoneAB: z.boolean().optional(),
  /** φ(∞,t₀) i udział obciążeń długotrwałych podane wprost. Brak = z załącznika B i z kombinacji prawie stałej. */
  pelzanie: wGranicach('pelzanie').optional(),
  udzialDlugotrwaly: z.number().min(0).max(1).optional(),
  odpornosc: z.literal(KLASY_TABLIC).optional(),
});

export type ElementSlup = z.infer<typeof zElementSlup>;

/**
 * Stopa albo ława pod słupem. Przekrój słupa należy do pręta, który stoi w węźle, więc stopa go nie powtarza. Siły są przepisane z zadania albo
 * oddane przez słup, i wtedy stopa trzyma je u siebie, bo zestaw dla gruntu to pary stałe i zmienne z różnych układów, a nie jeden stan
 * konstrukcji. Stopa w ramie może je też brać wprost z obwiedni.
 */
export const zElementStopa = z.object({
  id,
  nazwa: z.string().max(120).optional(),
  rodzaj: z.literal('stopa'),
  /** Węzeł, w którym słup kończy się na wierzchu stopy. */
  wezel: id,
  stopa: zKsztaltStopy.omit({ slup: true }),
  grunt: zGrunt,
  beton: z.enum(KLASY_BETONU),
  stal: z.enum(GATUNKI_STALI),
  /** Żelbet, kN/m³. */
  ciezar: wGranicach('ciezar'),
  /** Największy wymiar kruszywa, mm. */
  kruszywo: wGranicach('kruszywo'),
  parametry,
  pretySlupa: z.object({ zbrojenie: zZbrojenieSlupa, stal: z.enum(GATUNKI_STALI), wzdluzL: z.enum(['h', 'b']), przyklad: z.boolean().optional() }).optional(),
  /** Tylko te, które ktoś zmienił. Brak = załącznik krajowy do EC7. */
  wspolczynniki: zWspolczynnikiGruntu.partial().optional(),
  opcje: zOpcjeStopy.partial().optional(),
  /** Brak = z obwiedni ramy, w której stoi ten słup, liczone od nowa przy każdej zmianie. */
  sily: z.array(zZestawSilStopy).min(1).max(200).optional(),
  /** Skąd są siły, gdy nie wpisano ich ręcznie, i co trzeba o nich wiedzieć. */
  skadSily: z.object({ nazwa: z.string().max(120), uwaga: z.string().max(400).optional() }).optional(),
});

export type ElementStopa = z.infer<typeof zElementStopa>;

const zKtoTrzymaPas = z.discriminatedUnion('trzyma', [
  z.object({ trzyma: z.literal('nikt') }),
  z.object({ trzyma: z.literal('belki'), czescDlugosci: z.array(z.number().gt(0).lt(1)).min(1).max(20) }),
  z.object({ trzyma: z.literal('plyta') }),
]);

export type KtoTrzymaPasUkladu = z.infer<typeof zKtoTrzymaPas>;

type Granice = readonly [od: number, dokad: number];

export const GRANICE_BELKI_STALOWEJ = { rozpietosc: [1, 30], rozstaw: [0.3, 15], ugiecieGraniczne: [100, 1000] } as const satisfies Record<string, Granice>;

const [ODWROTNOSC_OD, ODWROTNOSC_DO] = GRANICE_BELKI_STALOWEJ.ugiecieGraniczne;

const ILE_WOLNO_SIE_UGIAC = `Ugięcie belki stalowej ogranicza się od L/${ODWROTNOSC_OD} do L/${ODWROTNOSC_DO}.`;

const zUgiecieStali = z.number().min(ODWROTNOSC_OD, ILE_WOLNO_SIE_UGIAC).max(ODWROTNOSC_DO, ILE_WOLNO_SIE_UGIAC);

export const zElementBelkaStalowa = z.object({
  id,
  nazwa: z.string().max(120).optional(),
  rodzaj: z.literal('belkaStalowa'),
  prety: naPretach.prety,
  gatunek: z.enum(GATUNKI_KONSTRUKCYJNE),
  gornyPas: zKtoTrzymaPas,
  obciazenieNa: z.enum(['gornyPas', 'os']).optional(),
  metoda: z.enum(['walcowane', 'ogolna']).optional(),
  ugiecieGraniczne: zUgiecieStali.optional(),
  oparcie: wGranicach('oparcie').optional(),
  zebra: z.literal(true).optional(),
});

export type ElementBelkaStalowa = z.infer<typeof zElementBelkaStalowa>;

export const zElement = z.discriminatedUnion('rodzaj', [zElementBelka, zElementSlup, zElementStopa, zElementBelkaStalowa]);

export type ElementUkladu = z.infer<typeof zElement>;

export type RodzajElementuUkladu = KazdyMaZakres<ElementUkladu['rodzaj']>;

export const MATERIAL_ELEMENTU = { belka: 'zelbet', slup: 'zelbet', stopa: 'zelbet', belkaStalowa: 'stal' } as const satisfies Record<ElementUkladu['rodzaj'], RodzajMaterialu>;

export type ElementStalowy = { [R in keyof typeof MATERIAL_ELEMENTU]: (typeof MATERIAL_ELEMENTU)[R] extends 'stal' ? R : never }[keyof typeof MATERIAL_ELEMENTU];

/** Element, który leży na prętach, a nie pod węzłem. */
export type ElementPretow = Exclude<ElementUkladu, { rodzaj: 'stopa' }>;

const TABLICE_I_STATYKA = 0.01;

export function jestProfilemBelki(p: PrzekrojUkladu | undefined): boolean {
  const profil = p?.rodzaj === 'wlasny' && p.nazwa !== undefined ? przekrojDwuteowy(p.nazwa) : null;

  return p?.rodzaj === 'wlasny' && profil !== null && Math.abs((100 * p.A) / profil.A - 1) < TABLICE_I_STATYKA && Math.abs((1e4 * p.I) / profil.Iy - 1) < TABLICE_I_STATYKA;
}

export function jestPrzekrojemStali(p: PrzekrojUkladu | undefined): boolean {
  if (p === undefined || p.rodzaj === 'sztywnosc') return false;

  if (p.rodzaj !== 'wlasny') return true;
  const zTablic = p.nazwa === undefined ? null : przekrojStalowy(p.nazwa);

  if (!zTablic) return p.h !== undefined;

  return Math.abs((100 * p.A) / zTablic.A - 1) < TABLICE_I_STATYKA && (zTablic.rodzaj === 'katownik' || Math.abs((1e4 * p.I) / zTablic.Iy - 1) < TABLICE_I_STATYKA);
}

export const zKsztaltUkladu = z.object({
  rodzaj: z.literal('uklad'),
  wersja: z.literal(2),
  nazwa: z.string().min(1).max(120),
  /** Ruchy, które węzły w ogóle mają. Rama płaska ma trzy z `OGRANICZENIA`. Brak = wszystkie sześć. */
  ruchy: z.array(z.enum(RUCHY)).min(1).optional(),
  /** Czy ścinanie też wygina pręty. Brak = nie, jak w obliczeniach na kartce. */
  scinanie: z.boolean().optional(),
  /**
   * Ile metrów ma l i ile kNm² ma EI, gdy zadanie jest na literach. Dokument trzyma zawsze metry i kNm², a ekran pisze 1,5 l i 2 EI.
   * Zmienia je `zmienMiare`, razem ze wszystkim, co jest ich wielokrotnością.
   */
  zapis: z.object({ l: wGranicach('miara').optional(), EI: wGranicach('miara').optional() }).optional(),
  wezly: z.array(zWezel).min(2).max(2000),
  materialy: z.array(zMaterial).max(50),
  przekroje: z.array(zPrzekrojUkladu).min(1).max(200),
  prety: z.array(zPret).min(1).max(4000),
  laczniki: z.array(zLacznik).max(2000).optional(),
  przypadki: z.array(zPrzypadek).min(1).max(60),
  obciazenia: z.array(zObciazenieUkladu).max(5000),
  kombinacje: z.array(zKombinacja).max(200).optional(),
  /** Brak = każdy element bierze współczynniki ze swoich `parametry`, a rama jest prosta. */
  obwiednia: zObwiednia.optional(),
  klimat: zUstawieniaKlimatu.optional(),
  elementy: z.array(zElement).max(500).optional(),
  agent: zSladAgenta,
});

export type Uklad = z.infer<typeof zKsztaltUkladu>;

/** Bliżej siebie dwa węzły są jednym miejscem, m. */
export const NAJKROTSZY_PRET = 1e-3;

/** Czy każdy pręt zaczyna się tam, gdzie kończy się poprzedni. */
export const jestCiagiem = (prety: readonly Pick<Pret, 'od' | 'do'>[]): boolean => prety.every((p, i) => i === 0 || prety[i - 1]!.do === p.od);

export const LUZ_NA_KONCU_M = LUZ_OSI_M;

export const metry = (v: number): string => `${zapis(v, 2)}\u202Fm`;

interface ZlePole {
  readonly pole: readonly string[];
  readonly tresc: string;
}

function pozaPretem(o: ObciazenieUkladu, dlugosc: (idPreta: string) => number | null): ZlePole | null {
  if (!('prety' in o) || o.rodzaj === 'temperatura') return null;

  const dlugosci = o.prety.flatMap((idPreta) => dlugosc(idPreta) ?? []);

  if (dlugosci.length < o.prety.length) return null;

  const L = dlugosci.reduce((s, l) => s + l, 0);

  if (o.rodzaj === 'pojazd') {
    return o.przejazd || osiePozaPretem(o, L).length < o.osie.length ? null
      : { pole: ['x'], tresc: `Pojazd ${o.nazwa || o.id} stoi w całości poza prętem, który ma ${metry(L)}. Postaw na nim choć jedną oś albo włącz przejazd.` };
  }

  const miejsca = 'x' in o ? [['x', o.x] as const] : [['x1', o.x1] as const, ['x2', o.x2] as const];
  const zle = miejsca.find(([, x]) => x < -LUZ_NA_KONCU_M || x > L + LUZ_NA_KONCU_M);

  return zle ? { pole: [zle[0]], tresc: `Obciążenie ${o.nazwa || o.id} sięga ${metry(zle[1])} od początku pręta, a pręt ma ${metry(L)}. Wpisz od 0 do ${metry(L)}.` } : null;
}

export const maWymiar = (s: PrzekrojUkladu | undefined, wymiar: 'h' | 'b'): boolean => s === undefined || (s.rodzaj !== 'sztywnosc' && s.rodzaj !== 'wlasny') || s[wymiar] !== undefined;

function ogrzanieBezWymiaru({ prety, roznica, roznicaBok = 0 }: Extract<ObciazenieUkladu, { rodzaj: 'temperatura' }>, przekroj: (pret: string) => PrzekrojUkladu | undefined): { readonly pole: string; readonly tresc: string } | null {
  for (const idPreta of prety) {
    if (roznica !== 0 && !maWymiar(przekroj(idPreta), 'h')) return { pole: 'roznica', tresc: `Pręt ${idPreta} nie ma podanej wysokości przekroju, a bez niej nie wiadomo, jak wygnie go nierówne ogrzanie. Podaj wysokość h w mm albo wpisz ogrzanie równe z obu stron.` };

    if (roznicaBok !== 0 && !maWymiar(przekroj(idPreta), 'b')) return { pole: 'roznicaBok', tresc: `Pręt ${idPreta} nie ma podanej szerokości przekroju, a bez niej nie wiadomo, jak wygnie go w bok nierówne ogrzanie. Podaj szerokość b w mm albo wpisz ogrzanie równe z obu stron.` };
  }

  return null;
}

/** Każdy id wskazuje coś, co istnieje, i nic nie ma dwóch właścicieli. Czy układ stoi, mówią dopiero obliczenia. */
export const zUklad = zKsztaltUkladu.superRefine((u, ctx) => {
  const zle = (path: (string | number)[], message: string) => ctx.addIssue({ code: 'custom', path, message });

  const zbior = (pole: 'wezly' | 'materialy' | 'przekroje' | 'prety' | 'laczniki' | 'przypadki' | 'obciazenia' | 'kombinacje' | 'elementy') => {
    const ids = new Set<string>();
    (u[pole] ?? []).forEach((v, i) => {
      if (ids.has(v.id)) zle([pole, i, 'id'], `Dwie rzeczy mają tę samą nazwę ${v.id}.`);
      ids.add(v.id);
    });

    return ids;
  };

  const [wezly, materialy_, przypadki] = [zbior('wezly'), zbior('materialy'), zbior('przypadki')];
  zbior('przekroje');
  zbior('prety');
  zbior('laczniki');
  zbior('obciazenia');
  zbior('kombinacje');
  zbior('elementy');
  const wezel = new Map(u.wezly.map((w) => [w.id, w]));
  const pret = new Map(u.prety.map((p) => [p.id, p]));
  const przekroj = new Map(u.przekroje.map((p) => [p.id, p]));
  u.prety.forEach((p, i) => {
    const [a, b] = [wezel.get(p.od), wezel.get(p.do)];

    if (!a) zle(['prety', i, 'od'], `Pręt ${p.id} zaczyna się w węźle ${p.od}, którego nie ma.`);

    if (!b) zle(['prety', i, 'do'], `Pręt ${p.id} kończy się w węźle ${p.do}, którego nie ma.`);

    if (a && b && Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) < NAJKROTSZY_PRET) zle(['prety', i], `Pręt ${p.id} nie ma długości, bo oba jego węzły leżą w tym samym miejscu.`);
    const s = przekroj.get(p.przekroj);

    if (!s) zle(['prety', i, 'przekroj'], `Pręt ${p.id} ma przekrój ${p.przekroj}, którego nie ma.`);

    if (p.material !== undefined && !materialy_.has(p.material)) zle(['prety', i, 'material'], `Pręt ${p.id} ma materiał ${p.material}, którego nie ma.`);

    if (s && s.rodzaj !== 'sztywnosc' && p.material === undefined) zle(['prety', i, 'material'], `Pręt ${p.id} nie ma materiału, a jego przekrój nie podaje sztywności.`);

    if (s?.rodzaj === 'sztywnosc' && s.EI === undefined && !p.praca) zle(['prety', i, 'przekroj'], `Pręt ${p.id} się zgina, więc jego typ musi mieć EI.`);
  });
  u.laczniki?.forEach((l, i) => {
    const [a, b] = [wezel.get(l.a), wezel.get(l.b)];

    if (!a || !b) zle(['laczniki', i], `Łącznik ${l.id} łączy węzeł, którego nie ma.`);
    else if (a === b) zle(['laczniki', i], `Łącznik ${l.id} łączy węzeł ${l.a} z nim samym.`);
    else if (Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) > NAJKROTSZY_PRET) zle(['laczniki', i], `Łącznik ${l.id} łączy węzły w różnych miejscach. Połącz je prętem.`);
    else if ((['x', 'y', 'z'] as const).some((k) => (a.podpora?.obrot?.[k] ?? 0) !== (b.podpora?.obrot?.[k] ?? 0))) zle(['laczniki', i], `Węzły łącznika ${l.id} mają różnie obrócone podpory.`);
  });

  const ciag = (path: (string | number)[], czyj: string, ids: readonly string[]) => {
    const lista = ids.map((v) => pret.get(v));
    const brak = ids.find((_, i) => !lista[i]);

    if (brak !== undefined) zle(path, `${czyj} leży na pręcie ${brak}, którego nie ma.`);
    else if (!jestCiagiem(lista as Pret[])) zle(path, `${czyj} leży na prętach, które nie łączą się po kolei w jeden ciąg.`);
  };

  const dlugosc = (idPreta: string): number | null => {
    const p = pret.get(idPreta);
    const [a, b] = [p && wezel.get(p.od), p && wezel.get(p.do)];

    return a && b ? Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) : null;
  };

  u.obciazenia.forEach((o, i) => {
    const poza = pozaPretem(o, dlugosc);

    if (poza) zle(['obciazenia', i, ...poza.pole], poza.tresc);
    const bezWymiaru = o.rodzaj === 'temperatura' ? ogrzanieBezWymiaru(o, (idPreta) => przekroj.get(pret.get(idPreta)?.przekroj ?? '')) : null;

    if (bezWymiaru) zle(['obciazenia', i, bezWymiaru.pole], bezWymiaru.tresc);

    if (!przypadki.has(o.przypadek)) zle(['obciazenia', i, 'przypadek'], `Obciążenie ${o.id} należy do przypadku ${o.przypadek}, którego nie ma.`);

    if ('prety' in o) {
      if (o.rodzaj === 'temperatura') {
        if (o.prety.some((p) => !pret.has(p))) zle(['obciazenia', i, 'prety'], `Obciążenie ${o.id} leży na pręcie, którego nie ma.`);
      } else ciag(['obciazenia', i, 'prety'], `Obciążenie ${o.id}`, o.prety);
    } else if (!wezly.has(o.wezel)) zle(['obciazenia', i, 'wezel'], `Obciążenie ${o.id} działa w węźle ${o.wezel}, którego nie ma.`);
  });

  for (const p of u.przypadki) {
    const jadace = u.obciazenia.flatMap((o, i) => (o.rodzaj === 'pojazd' && o.przejazd && o.przypadek === p.id ? [i] : []));
    const [, drugi] = jadace;

    if (p.grupa !== undefined && drugi !== undefined) zle(['obciazenia', drugi, 'przejazd'], `W ${p.nazwa || p.id} przejeżdżają dwa pojazdy, a ten schemat działa na zmianę z innymi. Przenieś drugi pojazd do osobnego schematu albo wyłącz jego przejazd.`);
  }

  const grupy = new Map<string, PrzypadekUkladu>();
  u.przypadki.forEach((p, i) => {
    if (p.grupa === undefined) return;

    if (jestKlimatyczne(p.dzialanie)) {
      const rodzina = TABELA_ODDZIALYWAN[p.dzialanie].grupa;
      const inny = u.przypadki.slice(0, i).find((q) => q.grupa !== undefined && q.grupa !== p.grupa && jestKlimatyczne(q.dzialanie) && TABELA_ODDZIALYWAN[q.dzialanie].grupa === rodzina);

      if (inny) zle(['przypadki', i, 'grupa'], `${p.nazwa || p.id} i ${inny.nazwa || inny.id} są w różnych grupach, więc ${rodzina === 'wiatr' ? 'dwa wiatry' : 'dwa śniegi'} działałyby naraz.`);
    }

    const pierwszy = grupy.get(p.grupa) ?? p;
    grupy.set(p.grupa, pierwszy);

    if (p.dzialanie === 'G') zle(['przypadki', i, 'grupa'], `${p.nazwa || p.id}: obciążenie stałe działa zawsze, więc nie może się wykluczać z innym.`);
    // Kombinacja daje całej grupie jedne ψ.
    else if (p.dzialanie !== pierwszy.dzialanie) zle(['przypadki', i, 'grupa'], `${p.nazwa || p.id} i ${pierwszy.nazwa || pierwszy.id} się wykluczają, więc muszą mieć to samo pochodzenie.`);
  });
  (u.kombinacje ?? []).forEach((k, i) => {
    for (const p of Object.keys(k.mnozniki)) if (!przypadki.has(p)) zle(['kombinacje', i, 'mnozniki'], `Kombinacja ${k.nazwa} używa przypadku ${p}, którego nie ma.`);
  });
  const zeStopa = new Set<string>();
  (u.elementy ?? []).forEach((e, i) => {
    if (e.rodzaj === 'stopa') {
      // Czy słup mieści się na stopie, mówią dopiero obliczenia. Inaczej za gruby słup zepsułby zapisany dokument.
      if (!wezly.has(e.wezel)) zle(['elementy', i, 'wezel'], `Stopa ${e.id} stoi w węźle ${e.wezel}, którego nie ma.`);
      else if (zeStopa.has(e.wezel)) zle(['elementy', i, 'wezel'], `W węźle ${e.wezel} stoją dwie stopy.`);
      zeStopa.add(e.wezel);

      return;
    }

    ciag(['elementy', i, 'prety'], `Element ${e.id}`, e.prety);
    const swoje = e.prety.flatMap((p) => pret.get(p) ?? []);

    if (swoje.some((p) => p.przekroj !== swoje[0]!.przekroj || p.material !== swoje[0]!.material || (p.obrot ?? 0) !== (swoje[0]!.obrot ?? 0))) {
      zle(['elementy', i, 'prety'], `Element ${e.id} musi mieć na całej długości ten sam przekrój, materiał i obrót.`);
    }

    if (!swoje[0]) return;
    const p = przekroj.get(swoje[0].przekroj);
    const zSwojegoMaterialu = rodzajMaterialuPreta(u, swoje[0]) === MATERIAL_ELEMENTU[e.rodzaj];

    if (e.rodzaj === 'belka' && (p?.rodzaj !== 'ksztalt' || !zSwojegoMaterialu)) zle(['elementy', i], `Element ${e.id} jest żelbetowy, więc potrzebuje kształtu przekroju i klasy betonu.`);

    if (e.rodzaj === 'belkaStalowa' && (!zSwojegoMaterialu || !jestPrzekrojemStali(p))) zle(['elementy', i], `Element ${e.id} jest stalowy, więc potrzebuje materiału „Stal” i profilu o wymiarach z tablic albo własnego przekroju z wysokością h.`);

    if (e.rodzaj === 'slup') {
      const okragly = p?.rodzaj === 'kolo';

      if (!zSwojegoMaterialu || !(okragly || (p?.rodzaj === 'ksztalt' && p.ksztalt.ksztalt === 'prostokat'))) zle(['elementy', i], `Słup ${e.id} potrzebuje przekroju prostokątnego albo okrągłego i klasy betonu.`);
      else if (okragly !== (e.zbrojenie.prety.uklad === 'okrag')) zle(['elementy', i, 'zbrojenie', 'prety'], okragly ? `Słup ${e.id} jest okrągły, więc pręty stoją na okręgu.` : `Słup ${e.id} jest prostokątny, więc pręty stoją na bokach.`);
    }
  });
});
