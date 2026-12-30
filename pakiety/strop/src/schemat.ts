/**
 * Teczka: elementy stropu i połączenia, którymi przekazują sobie siły. Sił w niej nie ma, zawsze wynikają z reszty.
 *
 * Jednostki jak w belce: m, a wymiary przekrojów mm, kN, kNm, kN/m. Siła przekazana jest dodatnia, gdy dociska odbiorcę.
 */
import { z } from 'zod';
import { ODDZIALYWANIA, zParametry, zPlyta, zProjekt } from '@strzemie/silnik';

const id = z.string().min(1).max(40);
const nazwa = z.string().min(1).max(120);
const dodatnia = z.number().positive();

/** Miejsce, z którego słup oddaje siły niżej. Belka i płyta mają w tym polu id podpory. */
export const PODSTAWA = 'podstawa';

/** Tyle o słupie, ile trzeba, żeby przeszły przez niego siły. Zbrojenie i nośność ma moduł słupa. */
export const zSlup = z.object({
  nazwa,
  przekroj: z.discriminatedUnion('ksztalt', [
    /** `h` leży w płaszczyźnie belki, którą słup podpiera. */
    z.object({ ksztalt: z.literal('prostokat'), b: dodatnia, h: dodatnia }),
    z.object({ ksztalt: z.literal('kolo'), srednica: dodatnia }),
  ]),
  /** Od wierzchu stopy do osi belki, m. */
  wysokosc: dodatnia.max(40),
  /** kN/m³. */
  ciezar: z.number().nonnegative(),
  /** Czy stopa trzyma słup przed obrotem. */
  podstawa: z.enum(['przegub', 'utwierdzenie']),
  /** To, co schodzi do głowicy spoza teczki, na przykład z wyższych kondygnacji i z dachu. Wartości charakterystyczne. */
  obciazenia: z.array(z.object({ id, nazwa: z.string().max(80), dzialanie: z.enum(ODDZIALYWANIA), N: z.number(), M: z.number() })).max(20),
  /** Współczynniki do kombinacji. */
  parametry: zParametry,
});

/** Tyle o stopie, ile trzeba, żeby policzyć siły w jej spodzie. */
export const zStopa = z.object({
  nazwa,
  /** W planie: `B` w płaszczyźnie belki, `L` w poprzek, m. */
  B: dodatnia.max(20),
  L: dodatnia.max(20),
  /** m. */
  wysokosc: dodatnia.max(5),
  /** kN/m³. */
  ciezar: z.number().nonnegative(),
  parametry: zParametry,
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
    nr: z.number().int().nonnegative().optional(),
    /** Id podpory, a w słupie `PODSTAWA`. */
    podpora: id,
  }),
  do: z.object({
    element: id,
    nr: z.number().int().nonnegative().optional(),
    /** Miejsce na belce, m. Płyta obciąża ją na całej długości, a słup i stopa mają jedno miejsce, więc wtedy pola nie ma. */
    x: z.number().nonnegative().optional(),
  }),
  /** Brak = jak w ustawieniach teczki. */
  droga: zDroga.optional(),
  /** Szerokość pasma podana wprost, m. Tylko z płyty i tylko przy drodze `pasmo`. Brak = połowy sąsiednich przęseł. */
  szerokosc: dodatnia.optional(),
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
  }),
});

export type Teczka = z.infer<typeof zTeczka>;
export type Element = z.infer<typeof zElement>;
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

export const nowaTeczka = (nazwaTeczki = 'Strop'): Teczka =>
  ({ rodzaj: 'teczka', wersja: 1, nazwa: nazwaTeczki, elementy: [], polaczenia: [], ustawienia: { droga: 'reakcja', skladanie: 'zajecia' } });
