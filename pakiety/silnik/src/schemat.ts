/**
 * Dokument projektu. Jedyne źródło prawdy o belce, wszystko inne jest z niego wyliczane.
 *
 * Jednostki dokumentu: położenie wzdłuż belki m, wymiary przekroju i prętów mm, siły kN,
 * momenty kNm, obciążenie liniowe kN/m, temperatura °C.
 *
 * Osie: x od lewego końca belki w prawo, y od spodu przekroju w górę, z w poprzek belki od osi symetrii,
 * a w przekroju kątowym od osi środnika.
 * Obciążenia i ugięcia są dodatnie w dół. Moment zginający dodatni rozciąga dół.
 * W bok dodatnia jest strona dodatniego z, czyli ku patrzącemu na belkę z boku. Wzdłuż belki dodatni jest kierunek w prawo.
 */
import { z } from 'zod';
import { wGranicach } from './dane/granice.ts';
import { zPodpory, zPrzegub } from './podpory.ts';
import { zPozar } from './pozar/ustawienia.ts';
import { zZeStropu } from './strop/schemat.ts';

const id = z.string().min(1).max(40);

export const KLASY_BETONU = [
  'C12/15', 'C16/20', 'C20/25', 'C25/30', 'C30/37', 'C35/45', 'C40/50',
  'C45/55', 'C50/60', 'C55/67', 'C60/75', 'C70/85', 'C80/95', 'C90/105',
] as const;

/** Najpierw gatunki produkowane dziś, potem dawne, spotykane w istniejących belkach. */
export const GATUNKI_STALI = [
  'B500A', 'B500B', 'B500C', 'B500SP', 'RB500W', 'BSt500S',
  'St0S-b', 'St3SX-b', 'St50B', '18G2-b', '20G2Y-b', '25G2S', '35G2Y', '34GS', '20G2VY-b',
] as const;

export const KLASY_EKSPOZYCJI = [
  'X0', 'XC1', 'XC2', 'XC3', 'XC4', 'XD1', 'XD2', 'XD3', 'XS1', 'XS2', 'XS3',
] as const;

/** Mróz (XF) i agresja chemiczna (XA). Nie zmieniają otuliny, tylko najniższą klasę betonu, więc podaje się je obok głównej klasy. */
export const KLASY_DODATKOWE = ['XF1', 'XF2', 'XF3', 'XF4', 'XA1', 'XA2', 'XA3'] as const;

/** Jak szybko twardnieje cement: S = wolno, N = normalnie, R = szybko. */
export const KLASY_CEMENTU = ['S', 'N', 'R'] as const;

/** Skała, z której jest kruszywo. Od niej zależy sztywność betonu, 3.1.3(2). */
export const RODZAJE_KRUSZYWA = ['kwarcyt', 'wapien', 'piaskowiec', 'bazalt'] as const;

/** G = stałe, A do H = użytkowe wg PN-EN 1991-1-1, dalej suwnice, klimat i wyjątkowe. */
export const ODDZIALYWANIA = [
  'G', 'A', 'B', 'C', 'D', 'E', 'F', 'Gp', 'H', 'suwnica', 'snieg', 'sniegGory', 'wiatr', 'temperatura', 'wyjatkowe',
] as const;

const zTeowy = z.object({
  ksztalt: z.literal('teowy'),
  /** Szerokość środnika. */
  bw: wGranicach('wymiar'),
  h: wGranicach('wymiar'),
  /** Szerokość współpracująca półki. */
  bf: wGranicach('wymiar'),
  hf: wGranicach('wymiar'),
  /** Gdzie leży półka. Z półką na dole to teowy odwrócony. */
  polka: z.enum(['gora', 'dol']),
})
  .refine((p) => p.bf >= p.bw, { path: ['bf'], message: 'Półka nie może być węższa od środnika.' })
  .refine((p) => p.hf < p.h, { path: ['hf'], message: 'Półka musi być niższa od belki.' });

const zDwuteowy = z.object({
  ksztalt: z.literal('dwuteowy'),
  h: wGranicach('wymiar'),
  /** Szerokość środnika. */
  bw: wGranicach('wymiar'),
  /** Półka górna: szerokość i grubość na końcu. */
  bg: wGranicach('wymiar'),
  hg: wGranicach('wymiar'),
  /** Półka dolna. */
  bd: wGranicach('wymiar'),
  hd: wGranicach('wymiar'),
  /** Wysokość skosu, na której półka zwęża się od pełnej szerokości do środnika. 0 = bez skosu. */
  skosG: wGranicach('wysieg'),
  skosD: wGranicach('wysieg'),
})
  .refine((p) => p.hg + p.skosG + p.hd + p.skosD < p.h, {
    path: ['h'], message: 'Półki ze skosami nie mieszczą się w wysokości belki. Zwiększ wysokość albo zmniejsz półki.',
  })
  .refine((p) => p.bw <= Math.min(p.bg, p.bd), { path: ['bw'], message: 'Środnik nie może być szerszy od półek.' });

const zSkrzynkowy = z.object({
  ksztalt: z.literal('skrzynkowy'),
  /** Szerokość między zewnętrznymi licami ścianek. */
  b: wGranicach('wymiar'),
  h: wGranicach('wymiar'),
  /** Grubość jednej ścianki. */
  tw: wGranicach('wymiar'),
  /** Grubość płyty górnej i dolnej. */
  tg: wGranicach('wymiar'),
  td: wGranicach('wymiar'),
  /** Wysięg płyty górnej poza ściankę, z każdej strony. */
  wspornik: wGranicach('wysieg'),
})
  .refine((p) => 2 * p.tw < p.b, { path: ['tw'], message: 'Dwie ścianki muszą być razem węższe niż skrzynka, inaczej nie ma otworu.' })
  .refine((p) => p.tg + p.td < p.h, {
    path: ['h'], message: 'Obie płyty nie mieszczą się w wysokości belki. Zwiększ wysokość albo zmniejsz płyty.',
  });

const zKatowy = z.object({
  ksztalt: z.literal('katowy'),
  /** Szerokość środnika. */
  bw: wGranicach('wymiar'),
  h: wGranicach('wymiar'),
  /** Szerokość półki razem ze środnikiem. */
  bf: wGranicach('wymiar'),
  hf: wGranicach('wymiar'),
  polka: z.enum(['gora', 'dol']),
  /** Strona, w którą wystaje półka. Prawa = dodatnie z. */
  strona: z.enum(['lewa', 'prawa']),
  /** Czy strop trzyma belkę z boku. Bez tego belka wygina się także w bok. */
  usztywniony: z.boolean(),
})
  .refine((p) => p.bf > p.bw, { path: ['bf'], message: 'Półka musi być szersza od środnika.' })
  .refine((p) => p.hf < p.h, { path: ['hf'], message: 'Półka musi być niższa od belki.' });

export const zPrzekroj = z.discriminatedUnion('ksztalt', [
  z.object({ ksztalt: z.literal('prostokat'), b: wGranicach('wymiar'), h: wGranicach('wymiar') }),
  zTeowy,
  zDwuteowy,
  zSkrzynkowy,
  zKatowy,
  z.object({
    ksztalt: z.literal('trapezowy'),
    /** Szerokość u góry i u spodu. */
    bg: wGranicach('wymiar'),
    bd: wGranicach('wymiar'),
    h: wGranicach('wymiar'),
  }),
]);

export const zGrupaPretow = z.object({
  id,
  polozenie: z.enum(['dol', 'gora', 'bok']),
  /** Numer warstwy od krawędzi, 1 = najbliżej. Dla 'bok' bez znaczenia. */
  warstwa: wGranicach('warstwaPretow').int(),
  /** Liczba prętów. Dla 'bok' łącznie na obu ścianach, parzysta. */
  liczba: z.number().int().min(1).max(20),
  srednica: wGranicach('srednica'),
  odX: wGranicach('naBelce'),
  doX: wGranicach('naBelce'),
  /**
   * Gdzie w poprzek leżą pręty dolne i górne: w środniku czy na całej szerokości półki. Brak = w środniku.
   * W skrzynce `srodnik` to obie ścianki, a `polka` to cała płyta. Dla 'bok' bez znaczenia.
   */
  zasieg: z.enum(['srodnik', 'polka']).optional(),
  glebiejMm: wGranicach('glebiej').optional(),
});

export const zStrefaStrzemion = z.object({
  id,
  odX: wGranicach('naBelce'),
  doX: wGranicach('naBelce'),
  srednica: wGranicach('srednica'),
  /** Liczba ramion przenoszących ścinanie w jednym środniku. Skrzynka ma dwa środniki, więc razem dwa razy tyle. */
  ramiona: wGranicach('ramiona').int(),
  rozstaw: wGranicach('rozstaw'),
});

/** Pręty w poprzek półek. Trzymają półkę przy środniku, a zamknięte pozwalają jej też pracować przy skręcaniu. */
export const zZbrojeniePolek = z.object({
  srednica: wGranicach('srednica'),
  rozstaw: wGranicach('rozstaw'),
  /** Zamknięte strzemię półki ma w styku ze środnikiem dwa ramiona, a pręt prosty jedno. */
  zamkniete: z.boolean(),
  /**
   * Pręty potrzebne na samo zginanie płyty w poprzek belki, cm²/m, w jednej warstwie: górą nad środnikiem, gdy półka jest u góry. Te same pręty
   * trzymają półkę, więc 6.2.4(5) każe je zsumować. 0 = płyta się nie zgina. Brak = nie podano i warunek mówi, że zginania nie doliczono.
   */
  zginaniePlyty: wGranicach('zginaniePlyty').optional(),
});

const obcBaza = { id, nazwa: z.string().max(80), dzialanie: z.enum(ODDZIALYWANIA) };
/** Skąd działa obciążenie. `dolna_polka` = wisi pod belką albo leży na jej dolnej półce, więc strzemiona muszą je podnieść. Brak = od góry. */
const poziom = z.enum(['gora', 'dolna_polka']).optional();

/** Kierunek siły skupionej i liniowej. Brak = w dół. */
const kierunek = {
  /** Stopnie od pionu w dół, dodatnie ku patrzącemu z boku. 90 = w bok, 180 = w górę. */
  kat: wGranicach('katObciazenia').optional(),
  /** Stopnie od przekroju w stronę prawego końca. 90 = wzdłuż belki. */
  pochylenie: wGranicach('pochylenie').optional(),
  /** Wysokość przyłożenia od spodu, mm. Brak = siła boczna nie skręca, a podłużna nie zgina. */
  wysokosc: wGranicach('mimosrod').optional(),
  /** Czy działa też w przeciwną stronę, jak wiatr. Brak = nie. */
  obustronne: z.boolean().optional(),
};

export const zObciazenie = z.discriminatedUnion('rodzaj', [
  z.object({
    ...obcBaza,
    rodzaj: z.literal('sila'),
    x: wGranicach('naBelce'),
    /** kN, dodatnia w dół. */
    P: wGranicach('sila'),
    /** Przesunięcie linii działania od osi belki, mm. Daje moment skręcający P·e. */
    mimosrod: wGranicach('mimosrod'),
    poziom,
    szerokoscZebra_mm: wGranicach('oparcie').optional(),
    ...kierunek,
  }),
  z.object({
    ...obcBaza,
    rodzaj: z.literal('liniowe'),
    x1: wGranicach('naBelce'),
    x2: wGranicach('naBelce'),
    /** kN/m na początku i na końcu odcinka, liniowo pomiędzy. */
    q1: wGranicach('rozlozone'),
    q2: wGranicach('rozlozone'),
    mimosrod: wGranicach('mimosrod'),
    poziom,
    ...kierunek,
    /** Skąd wzięła się wartość zebrana ze stropu. Silnik jej nie czyta, liczy z q1 i q2. Brak = wpisana wprost. */
    zeStropu: zZeStropu.optional(),
  }),
  z.object({
    ...obcBaza,
    rodzaj: z.literal('moment'),
    x: wGranicach('naBelce'),
    /** kNm, dodatni zgodnie z ruchem wskazówek zegara (skok M w górę przy przejściu w prawo). */
    M: wGranicach('moment'),
    /** Płaszczyzna momentu, stopnie jak dla siły: 0 = zgina w pionie, 90 = w bok. Brak = 0. */
    kat: kierunek.kat,
  }),
  z.object({
    ...obcBaza,
    rodzaj: z.literal('skrecajacy'),
    x: wGranicach('naBelce'),
    /** kNm. */
    T: wGranicach('moment'),
  }),
  z.object({
    ...obcBaza,
    rodzaj: z.literal('skrecajace_liniowe'),
    x1: wGranicach('naBelce'),
    x2: wGranicach('naBelce'),
    /** kNm/m. */
    t1: wGranicach('moment'),
    t2: wGranicach('moment'),
  }),
  z.object({
    ...obcBaza,
    rodzaj: z.literal('pojazd'),
    /** Położenie pierwszej osi, m. */
    x: wGranicach('pojazd'),
    /** Osie: odległość od pierwszej osi w m i nacisk w kN. */
    osie: z.array(z.object({ dx: wGranicach('naBelce'), P: wGranicach('nacisk') })).min(1).max(8),
    /** Czy obwiednia ma uwzględnić przejazd po całej belce. */
    przejazd: z.boolean(),
    poziom,
    /**
     * Siły poziome suwnicy, w obie strony na zmianę: `H` to siła w bok na każdą oś, kN, a `ramie` wysokość przyłożenia nad górą belki,
     * mm, np. wysokość szyny. Brak = pojazd działa tylko w dół.
     */
    poziome: z.object({ H: wGranicach('silaBezZnaku'), ramie: wGranicach('wysieg') }).optional(),
  }),
  z.object({
    ...obcBaza,
    rodzaj: z.literal('temperatura'),
    /** Różnica temperatur góra minus dół, °C. */
    roznica: wGranicach('temperatura'),
    /** Różnica temperatur przód minus tył, °C. Przód to strona patrzącego. Brak = 0. */
    roznicaBok: wGranicach('temperatura').optional(),
    /** Zmiana temperatury całego przekroju, °C. Działa tylko między podporami, które trzymają belkę wzdłuż. Brak = 0. */
    rownomierna: wGranicach('temperatura').optional(),
  }),
]);

/** Współczynniki obliczeniowe. Wartości domyślne to załącznik krajowy PL, użytkownik może je zmienić. */
export const zParametry = z.object({
  gammaC: wGranicach('gammaC'),
  gammaS: wGranicach('gammaS'),
  alfaCC: wGranicach('alfaCC'),
  alfaCT: wGranicach('alfaCT'),
  cotThetaMin: wGranicach('cotTheta'),
  cotThetaMax: wGranicach('cotTheta'),
  /** null = program dobiera najkorzystniejszy kąt w podanych granicach. */
  cotTheta: wGranicach('cotTheta').nullable(),
  /** Reguła kombinacji podstawowej PN-EN 1990. */
  kombinacja: z.enum(['6.10', '6.10ab']),
  gammaGsup: wGranicach('gammaGsup'),
  gammaGinf: wGranicach('gammaGinf'),
  gammaQ: wGranicach('gammaQ'),
  ksi: wGranicach('ksi'),
  /** Czy obciążenia zmienne układać niekorzystnie przęsłami. */
  szachownica: z.boolean(),
  /** Graniczna szerokość rysy, mm. */
  wMax: wGranicach('rysa'),
  /** Mianownik granicznego ugięcia L/n. */
  ugiecieGraniczne: wGranicach('ugiecie'),
});

export const zZmianaAgenta = z.object({ kto: z.string().min(1).max(80), kiedy: z.iso.datetime(), co: z.string().min(1).max(300) });

export const zSladAgenta = z.array(zZmianaAgenta).max(100).optional();

export type ZmianaAgenta = z.infer<typeof zZmianaAgenta>;

export const zProjekt = z.object({
  wersja: z.literal(1),
  nazwa: z.string().min(1).max(120),
  belka: z.object({
    dlugosc: wGranicach('dlugoscBelki'),
    podpory: zPodpory,
    /** Miejsca, w których belka jest przecięta i połączona luźniej, na przykład w belce Gerbera. Brak = ciągła na całej długości. */
    przeguby: z.array(zPrzegub).max(8).optional(),
    /** Czy strop albo inny element trzyma ściskany pas belki z boku na całej długości. Brak = trzymają ją tylko podpory. */
    stezonaZBoku: z.boolean().optional(),
    /** Strzałka odwrotna: o tyle szalunek jest wygięty w górę w środku przęsła i na końcu wspornika, mm. Brak = 0. */
    strzalkaOdwrotna: wGranicach('strzalka').optional(),
    /** Mianownik granicznego przyrostu ugięcia L/n po wykonaniu ścianek. Brak = nie wiadomo, czy będą, więc program liczy go dla 500 i tylko pyta. null = nie stanie nic kruchego. */
    przyrostGraniczny: wGranicach('ugiecie').nullable().optional(),
    /** Obrót przekroju wokół osi, stopnie, na przykład belka na spadku dachu. Kąt obciążenia nadal liczy się od pionu. Brak = 0. */
    obrot: wGranicach('obrot').optional(),
  }),
  przekroj: zPrzekroj,
  materialy: z.object({
    beton: z.enum(KLASY_BETONU),
    /** Wytrzymałość walcowa z odwiertów w istniejącej belce, MPa. Zastępuje klasę i nie zależy już od wieku. Brak = klasa. */
    betonZBadan: z.union([z.object({ srednia: wGranicach('zBadan') }), z.object({ charakterystyczna: wGranicach('zBadan') })]).optional(),
    stalPodluzna: z.enum(GATUNKI_STALI),
    stalStrzemion: z.enum(GATUNKI_STALI),
    /** Największy wymiar kruszywa, mm. */
    kruszywo: wGranicach('kruszywo'),
    /** Skała, z której jest kruszywo. Brak = kwarcyt, dla którego norma podaje sztywność betonu. */
    rodzajKruszywa: z.enum(RODZAJE_KRUSZYWA).optional(),
    /** Ciężar objętościowy żelbetu, kN/m³. */
    ciezar: wGranicach('ciezar'),
    /** Brak = N. */
    cement: z.enum(KLASY_CEMENTU).optional(),
  }),
  srodowisko: z.object({
    ekspozycja: z.enum(KLASY_EKSPOZYCJI),
    /** Mróz i chemia działające razem z główną klasą. Brak = nie ma ich. */
    ekspozycjaDodatkowa: z.array(z.enum(KLASY_DODATKOWE)).max(KLASY_DODATKOWE.length).optional(),
    /** Projektowy okres użytkowania, lata. Brak = 50. */
    okresUzytkowania: z.union([z.literal(50), z.literal(100)]).optional(),
    /** Wilgotność względna otoczenia, %. */
    wilgotnosc: wGranicach('wilgotnosc'),
    /** Wiek betonu w chwili obciążenia, dni. */
    wiekObciazenia: wGranicach('wiek'),
  }),
  zbrojenie: z.object({
    /** Otulina nominalna do strzemienia, mm. */
    otulina: wGranicach('otulina'),
    /** Odchyłka otulenia Δc_dev: o tyle otulina na budowie może wyjść mniejsza od podanej, mm. Brak = 10. */
    odchylkaOtuliny: wGranicach('odchylka').optional(),
    prety: z.array(zGrupaPretow).max(24),
    strzemiona: z.array(zStrefaStrzemion).max(12),
    /** Wspólne dla wszystkich półek, na całej długości belki. null = nie podano. */
    polki: zZbrojeniePolek.nullable().default(null),
  }),
  ciezarWlasny: z.boolean(),
  /** Brak = pożar wyłączony. */
  pozar: zPozar,
  obciazenia: z.array(zObciazenie).max(40),
  parametry: zParametry,
  agent: zSladAgenta,
  zadanieOdProwadzacego: z.literal(true).optional(),
});

export type { Podpora, PrzegubBelki, Wiez, Wiezy } from './podpory.ts';
export type Przekroj = z.infer<typeof zPrzekroj>;
export type GrupaPretow = z.infer<typeof zGrupaPretow>;
export type StrefaStrzemion = z.infer<typeof zStrefaStrzemion>;
export type ZbrojeniePolek = z.infer<typeof zZbrojeniePolek>;
export type Obciazenie = z.infer<typeof zObciazenie>;
export type RodzajObciazenia = Obciazenie['rodzaj'];
export type Parametry = z.infer<typeof zParametry>;
export type Projekt = z.infer<typeof zProjekt>;
export type BetonZBadan = NonNullable<Projekt['materialy']['betonZBadan']>;
export type KlasaBetonu = (typeof KLASY_BETONU)[number];
export type GatunekStali = (typeof GATUNKI_STALI)[number];
export type KlasaEkspozycji = (typeof KLASY_EKSPOZYCJI)[number];
export type KlasaDodatkowa = (typeof KLASY_DODATKOWE)[number];
export type KlasaCementu = (typeof KLASY_CEMENTU)[number];
export type RodzajKruszywa = (typeof RODZAJE_KRUSZYWA)[number];
export type IdOddzialywania = (typeof ODDZIALYWANIA)[number];
