/**
 * Teczka: elementy stropu i połączenia, którymi przekazują sobie siły. Sił w niej nie ma, zawsze wynikają z reszty.
 *
 * Jednostki jak w belce: m, a wymiary przekrojów mm, kN, kNm, kN/m. Siła przekazana jest dodatnia, gdy dociska odbiorcę.
 */
import { z } from 'zod';
import { KLASY_TABLIC, ODDZIALYWANIA, wGranicach, zKsztaltStopy, zParametry, zPlyta, zProjekt, zSladAgenta, zZbrojenieSlupa, type KazdyMaZakres } from '@strzemie/silnik';
import { kluczNazwy } from '@strzemie/silnik/wspolne';
import { zElementSlup, zElementStopa, zMaterial } from '@strzemie/uklady';

const id = z.string().min(1).max(40);
const nazwa = z.string().min(1).max(120);

/** Miejsce, z którego słup oddaje siły niżej. Belka i płyta mają w tym polu id podpory. */
export const PODSTAWA = 'podstawa';

const { beton, wiek, cement, kruszywo } = zMaterial.options[0].shape;

/** To, co wybiera się na ekranie słupa i czego strop sam nie wie. Każde pole z osobna może być puste: beton jest wtedy taki jak w stropie, a reszta domyślna. */
const zUstawieniaSlupa = z.object({
  beton, wiek, cement, kruszywo,
  ...zElementSlup.pick({ stalPodluzna: true, stalStrzemion: true, srodowisko: true, wyboczenie: true, metoda: true, imperfekcja: true, przyblizoneAB: true }).shape,
}).partial();
export type UstawieniaSlupa = z.infer<typeof zUstawieniaSlupa>;

/** Przez słup przechodzą siły, a z prętami program sprawdza też jego nośność. */
export const zSlup = z.object({
  nazwa,
  przekroj: z.discriminatedUnion('ksztalt', [
    /** `h` leży w płaszczyźnie belki, którą słup podpiera. */
    z.object({ ksztalt: z.literal('prostokat'), b: wGranicach('wymiar'), h: wGranicach('wymiar') }),
    z.object({ ksztalt: z.literal('kolo'), srednica: wGranicach('wymiar') }),
  ]),
  /** Od wierzchu stopy do osi belki, m. */
  wysokosc: z.number().gt(0).max(40),
  /** kN/m³. */
  ciezar: wGranicach('ciezarWlasny'),
  /** Czy stopa trzyma słup przed obrotem. */
  podstawa: z.enum(['przegub', 'utwierdzenie']),
  /** To, co schodzi do głowicy spoza teczki, na przykład z wyższych kondygnacji i z dachu. Wartości charakterystyczne. */
  obciazenia: z.array(z.object({ id, nazwa: z.string().max(80), dzialanie: z.enum(ODDZIALYWANIA), N: wGranicach('sila'), M: wGranicach('moment') })).max(20),
  /** Współczynniki do kombinacji. */
  parametry: zParametry,
  /** Brak = nikt jeszcze nie dobrał prętów, więc program podaje siły, a o nośności milczy. */
  zbrojenie: zZbrojenieSlupa.optional(),
  ustawienia: zUstawieniaSlupa.optional(),
});

/** To, co wybiera się na ekranie stopy. Brak pola = wartość ze `stopaDomyslnie` w `na-uklad.ts`. */
const zUstawieniaStopy = z.object({
  /** Stopnie nad podstawą, od dołu. Podstawa to `B`, `L` i to, co zostaje z `wysokosc`. */
  wyzszeStopnie: zKsztaltStopy.shape.stopnie,
  ...zKsztaltStopy.pick({ przesuniecie: true, glebokosc: true, zasypka: true, naziom: true, naziomZObuStron: true, przemarzanie: true }).shape,
  ...zElementStopa.pick({ grunt: true, beton: true, stal: true, kruszywo: true, wspolczynniki: true, opcje: true }).shape,
}).partial();
export type UstawieniaStopy = z.infer<typeof zUstawieniaStopy>;

export const zStopa = z.object({
  nazwa,
  /** W planie: `B` w płaszczyźnie belki, `L` w poprzek, m. */
  B: z.number().gt(0).max(20),
  L: z.number().gt(0).max(20),
  /** Cała, razem ze stopniami, m. */
  wysokosc: z.number().gt(0).max(5),
  /** kN/m³. */
  ciezar: wGranicach('ciezarWlasny'),
  parametry: zParametry,
  /** Brak = jak w słupie. */
  zbrojenie: zKsztaltStopy.shape.zbrojenie.optional(),
  ustawienia: zUstawieniaStopy.optional(),
});

const wspolne = {
  id,
  /** Ile takich samych sztuk stoi w stropie. Każda może dostawać inną siłę. Brak = jedna. */
  ile: z.number().int().min(1).max(200).optional(),
};

export const zElement = z.discriminatedUnion('rodzaj', [
  z.object({ ...wspolne, rodzaj: z.literal('plyta'), plyta: zPlyta }),
  z.object({ ...wspolne, rodzaj: z.literal('belka'), projekt: zProjekt }),
  z.object({ ...wspolne, rodzaj: z.literal('slup'), slup: zSlup }),
  z.object({ ...wspolne, rodzaj: z.literal('stopa'), stopa: zStopa }),
]);

/**
 * Jak płyta albo belka oddaje obciążenie podporze.
 * `reakcja` = reakcja belki ciągłej. `pasmo` = każde przęsło jak swobodnie podparte, czyli po połowie na obie strony.
 */
export const zDroga = z.enum(['reakcja', 'pasmo']);

export const zPolaczenie = z.object({
  id,
  z: z.object({
    element: id,
    /** Która sztuka, od 0. Brak = pierwsza. */
    nr: z.number().int().min(0).max(199).optional(),
    /** Id podpory, a w słupie `PODSTAWA`. */
    podpora: id,
  }),
  do: z.object({
    element: id,
    nr: z.number().int().min(0).max(199).optional(),
    /** Miejsce na belce, m. Płyta obciąża ją na całej długości, a słup i stopa mają jedno miejsce, więc wtedy pola nie ma. */
    x: wGranicach('naBelce').optional(),
  }),
  /** Brak = jak w ustawieniach teczki. */
  droga: zDroga.optional(),
  /** Szerokość pasma podana wprost, m. Tylko z płyty i tylko przy drodze `pasmo`. Brak = połowy sąsiednich przęseł. */
  szerokosc: wGranicach('szerokoscStropu').optional(),
});

export const zTeczka = z.object({
  rodzaj: z.literal('teczka'),
  wersja: z.literal(1),
  nazwa,
  elementy: z.array(zElement).max(40),
  polaczenia: z.array(zPolaczenie).max(2000),
  ustawienia: z.object({
    droga: zDroga,
    /** `zajecia` = na każdym styku zostaje największa reakcja. `uklad` = siły w jednym elemencie pochodzą z jednego układu obciążeń. */
    skladanie: z.enum(['zajecia', 'uklad']),
    odpornosc: z.literal(KLASY_TABLIC).optional(),
  }),
  agent: zSladAgenta,
});

export type Teczka = z.infer<typeof zTeczka>;
export type Element = z.infer<typeof zElement>;

export type RodzajElementu = KazdyMaZakres<Element['rodzaj']>;
export type Polaczenie = z.infer<typeof zPolaczenie>;
export type Droga = z.infer<typeof zDroga>;
export type Skladanie = Teczka['ustawienia']['skladanie'];
export type Slup = z.infer<typeof zSlup>;
export type Stopa = z.infer<typeof zStopa>;

/** Nazwa ma jednego właściciela: dokument elementu. */
export function nazwaElementu(e: Element): string {
  switch (e.rodzaj) {
    case 'plyta': return e.plyta.nazwa;
    case 'belka': return e.projekt.nazwa;
    case 'slup': return e.slup.nazwa;
    case 'stopa': return e.stopa.nazwa;
    default: return e satisfies never;
  }
}

export const ileSztuk = (e: Element): number => e.ile ?? 1;

export const nazwaSztuki = (e: Element, nr = 0): string => (ileSztuk(e) > 1 ? `${nazwaElementu(e)} ${nr + 1}` : nazwaElementu(e));

export interface WskazanaSztuka {
  readonly element: Element;
  readonly nr?: number;
}

export function sztukiPoNazwie({ elementy }: Pick<Teczka, 'elementy'>, nazwana: string): readonly WskazanaSztuka[] {
  const wprost = elementy.find((e) => e.id === nazwana);

  if (wprost) return [{ element: wprost }];
  const szukana = kluczNazwy(nazwana);
  const calych = elementy.filter((e) => kluczNazwy(nazwaElementu(e)) === szukana);

  return calych.length > 0 ? calych.map((element) => ({ element }))
    : elementy.flatMap((element) => Array.from({ length: ileSztuk(element) }, (_, nr) => ({ element, nr })).filter(({ nr }) => kluczNazwy(nazwaSztuki(element, nr)) === szukana));
}

export const nowaTeczka = (nazwaTeczki = 'Strop'): Teczka =>
  ({ rodzaj: 'teczka', wersja: 1, nazwa: nazwaTeczki, elementy: [], polaczenia: [], ustawienia: { droga: 'reakcja', skladanie: 'zajecia' } });
