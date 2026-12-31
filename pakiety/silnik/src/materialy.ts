/** Własności betonu wg tablicy 3.1 PN-EN 1992-1-1 i stali zbrojeniowej. MPa, odkształcenia bezwymiarowe. */
import type { BetonZBadan, GatunekStali, KlasaBetonu, KlasaCementu, RodzajKruszywa } from './schemat.ts';
import { plKrotko } from './zapis.ts';

export interface Beton {
  /** null = beton o zmierzonej wytrzymałości, bez klasy. */
  klasa: KlasaBetonu | null;
  fck: number;
  fckCube: number;
  fcm: number;
  fctm: number;
  fctk005: number;
  Ecm: number;
  /** Wykres nieliniowy 3.14. */
  epsC1: number;
  epsCu1: number;
  /** Wykres paraboliczno-prostokątny 3.17. */
  epsC2: number;
  epsCu2: number;
  n: number;
  epsC3: number;
  epsCu3: number;
  /** Blok prostokątny 3.19 do 3.22. */
  lambda: number;
  eta: number;
}

export interface Stal {
  gatunek: GatunekStali;
  fyk: number;
  /** Stosunek f_t / f_y. */
  k: number;
  epsUk: number;
  Es: number;
  zebrowana: boolean;
  /** Klasa wg PN-B-03264, tak opisują stal dawne projekty. */
  klasaPN: string;
  /** Gatunek wycofany, tylko do oceny istniejących belek. */
  dawna: boolean;
}

export function betonKlasy(klasa: KlasaBetonu): Beton {
  const [fck, fckCube] = klasa.slice(1).split('/').map(Number) as [number, number];
  return wlasnosciBetonu(klasa, fck, fckCube, fck + 8);
}

/**
 * Beton o średniej wytrzymałości walcowej `fcm` zmierzonej na próbkach, np. z laboratorium. Wzory są te same co dla klas,
 * a fck = fcm - 8. Poniżej fcm = 16 MPa, gdzie norma nie ma już klas, przyjmujemy fck = fcm / 2, żeby fck nie spadło do zera.
 */
export const betonZeSredniej = (fcm: number): Beton => {
  const fck = Math.max(fcm - 8, fcm / 2);
  return wlasnosciBetonu(null, fck, fck / 0.8, fcm);
};

/** Najmocniejszy beton, dla którego norma ma wzory: C90/105, 3.1.2(2)P. Dalej ν = 0,6·(1 − f_ck/250) schodzi do zera, a potem poniżej. */
export const NAJMOCNIEJSZY_BETON = 90;

const zmierzonaSrednia = (b: BetonZBadan): number => ('srednia' in b ? b.srednia : Math.min(b.charakterystyczna + 8, 2 * b.charakterystyczna));

/** Wytrzymałość charakterystyczna wprost z badań, MPa, także większa od tej, z którą wolno liczyć. */
export const zmierzoneFck = (b: BetonZBadan): number => betonZeSredniej(zmierzonaSrednia(b)).fck;

/**
 * Beton o wytrzymałości z odwiertów. Do 8 MPa f_cm = 2·f_ck, a wyżej f_cm = f_ck + 8, więc `betonZeSredniej` odda to samo f_ck.
 * Mocniejszy od C90/105 liczymy jak C90/105, a mówi o tym `uwagiPozaNorma`.
 */
export const betonZBadan = (b: BetonZBadan): Beton => betonZeSredniej(Math.min(zmierzonaSrednia(b), NAJMOCNIEJSZY_BETON + 8));

/** Do zdań na ekranie: „C30/37” albo „o f_ck = 14 MPa”, gdy klasy nie ma. */
export const nazwaBetonu = ({ klasa, fck }: Beton): string => klasa ?? `o f_ck = ${plKrotko(fck, 1)} MPa`;

/** Ile razy sztywniejszy jest beton z kruszywem z danej skały niż z kwarcytem, 3.1.3(2). */
export const SZTYWNOSC_KRUSZYWA: Record<RodzajKruszywa, number> = { kwarcyt: 1, wapien: 0.9, piaskowiec: 0.7, bazalt: 1.2 };

/**
 * Od kruszywa zależy tylko sztywność. Wytrzymałość podaje klasa albo badanie. Norma podaje ε_c1 dla kwarcytu, a gdyby przy miększym
 * kruszywie zostało takie samo, wykres (3.14) schodziłby poniżej zera. Miększy beton skraca się więc przy szczycie proporcjonalnie bardziej,
 * a kształt wykresu zostaje. To przyjęcie własne, używane tylko w próbie do zniszczenia i w stanie `teraz`.
 */
export function betonZKruszywem(beton: Beton, rodzaj: RodzajKruszywa): Beton {
  const ile = SZTYWNOSC_KRUSZYWA[rodzaj];
  return ile === 1 ? beton : { ...beton, Ecm: ile * beton.Ecm, epsC1: beton.epsC1 / Math.min(1, ile) };
}

/** Współczynnik `s` ze wzoru (3.2). */
const TWARDNIENIE: Record<KlasaCementu, number> = { S: 0.38, N: 0.25, R: 0.2 };

/** Jaką część wytrzymałości z 28. dnia beton ma po `wiek` dniach, (3.2). Później norma przyrostu nie pozwala wykorzystać. */
export const dojrzalosc = (wiek: number, cement: KlasaCementu): number =>
  (wiek >= 28 ? 1 : Math.exp(TWARDNIENIE[cement] * (1 - Math.sqrt(28 / wiek))));

/**
 * Beton w wieku `wiek` dni, 3.1.2(5) do (9). Po 28. dniu oddaje ten sam beton.
 * Bardzo młody beton nie ma jeszcze wytrzymałości charakterystycznej (f_cm - 8 < 0), więc zostaje symboliczny 1 MPa: belka i tak nie przejdzie.
 */
export function betonWWieku(beton: Beton, wiek: number, cement: KlasaCementu): Beton {
  const udzial = dojrzalosc(wiek, cement);
  if (udzial === 1) return beton;
  const fcm = udzial * beton.fcm;
  const fck = Math.max(fcm - 8, 1);
  return {
    ...beton, fcm, fck, fckCube: (beton.fckCube * fck) / beton.fck,
    fctm: udzial * beton.fctm, fctk005: udzial * beton.fctk005,
    // (3.5) z tablicą 3.1, razem z poprawką na kruszywo, którą beton po 28 dniach już ma.
    Ecm: modul(fcm) * (beton.Ecm / modul(beton.fcm)),
  };
}

/** E_cm betonu z kruszywem kwarcytowym, tablica 3.1. */
const modul = (fcm: number): number => 22_000 * (fcm / 10) ** 0.3;

function wlasnosciBetonu(klasa: KlasaBetonu | null, fck: number, fckCube: number, fcm: number): Beton {
  const fctm = fck <= 50 ? 0.3 * fck ** (2 / 3) : 2.12 * Math.log(1 + fcm / 10);
  const wysoki = fck > 50;
  const reszta = ((90 - fck) / 100) ** 4;
  const epsCu2 = wysoki ? 2.6 + 35 * reszta : 3.5;
  return {
    klasa,
    fck,
    fckCube,
    fcm,
    fctm,
    fctk005: 0.7 * fctm,
    Ecm: modul(fcm),
    epsC1: Math.min(0.7 * fcm ** 0.31, 2.8) / 1000,
    epsCu1: (wysoki ? 2.8 + 27 * ((98 - fcm) / 100) ** 4 : 3.5) / 1000,
    // Dla C90/105 wzór daje epsC2 o włos większe od epsCu2.
    epsC2: Math.min(wysoki ? 2 + 0.085 * (fck - 50) ** 0.53 : 2, epsCu2) / 1000,
    epsCu2: epsCu2 / 1000,
    n: wysoki ? 1.4 + 23.4 * reszta : 2,
    epsC3: (wysoki ? 1.75 + (0.55 * (fck - 50)) / 40 : 1.75) / 1000,
    epsCu3: epsCu2 / 1000,
    lambda: wysoki ? 0.8 - (fck - 50) / 400 : 0.8,
    eta: wysoki ? 1 - (fck - 50) / 200 : 1,
  };
}

const ES = 200_000;

const stal = (
  gatunek: GatunekStali, klasaPN: string, fyk: number, k: number, epsUk: number, powierzchnia: 'zebrowana' | 'gladka' = 'zebrowana',
): Stal => ({
  gatunek, klasaPN, fyk, k, epsUk, Es: ES, zebrowana: powierzchnia === 'zebrowana', dawna: false,
});
const dawna = (...dane: Parameters<typeof stal>): Stal => ({ ...stal(...dane), dawna: true });

/** Źródła wartości: research/dane/stal.json. Dla dawnych gatunków epsUk to dolna granica z normy, nie pomiar. */
export const STALE: Record<GatunekStali, Stal> = {
  B500A: stal('B500A', 'A-IIIN', 500, 1.05, 0.025),
  B500B: stal('B500B', 'A-IIIN', 500, 1.08, 0.05),
  B500C: stal('B500C', 'A-IIIN', 500, 1.15, 0.075),
  B500SP: stal('B500SP', 'A-IIIN', 500, 1.15, 0.08),
  RB500W: stal('RB500W', 'A-IIIN', 500, 1.08, 0.05),
  BSt500S: stal('BSt500S', 'A-IIIN', 500, 1.08, 0.05),
  'St0S-b': dawna('St0S-b', 'A-0', 220, 1.364, 0.05, 'gladka'),
  'St3SX-b': dawna('St3SX-b', 'A-I', 240, 1.333, 0.05, 'gladka'),
  St50B: dawna('St50B', 'A-II', 355, 1.352, 0.05),
  '18G2-b': dawna('18G2-b', 'A-II', 355, 1.352, 0.05),
  '20G2Y-b': dawna('20G2Y-b', 'A-II', 355, 1.352, 0.05),
  '25G2S': dawna('25G2S', 'A-III', 395, 1.342, 0.05),
  '35G2Y': dawna('35G2Y', 'A-III', 410, 1.341, 0.05),
  '34GS': dawna('34GS', 'A-III', 410, 1.341, 0.05),
  '20G2VY-b': dawna('20G2VY-b', 'A-IIIN', 490, 1.204, 0.025),
};

export const stalGatunku = (gatunek: GatunekStali): Stal => STALE[gatunek];
