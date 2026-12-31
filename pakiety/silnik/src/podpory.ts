/**
 * Podpory i przeguby. Podpora to lista ruchów, które belce zabiera, a jej nazwa to gotowy zestaw takich ruchów. Przegub działa odwrotnie:
 * oddaje ruch, który ciągła belka miała zabrany. Nazwy i symbole: research/19.
 *
 * Reszta silnika nie pyta o nazwę podpory, tylko o to, co ona robi: `oparta`, `zamocowana`, `trzyma`.
 */
import { wGranicach } from './dane/granice.ts';
import { z } from 'zod';

const id = z.string().min(1).max(40);

/**
 * Co podpora robi z jednym ruchem belki. `sztywnosc` to siła na metr przesunięcia, kN/m, a przy obrocie moment na radian, kNm/rad:
 * podpora ustępuje, ale tym mocniej się opiera.
 */
export const zWiez = z.union([z.enum(['wolny', 'zablokowany']), z.object({ sztywnosc: wGranicach('sztywnosc') })]);
export type Wiez = z.infer<typeof zWiez>;

/** Ruchy w płaszczyźnie pionowej, czyli te, które widać z boku. */
export const zWiezy = z.object({
  /** W dół i w górę, w poprzek belki. */
  pion: zWiez,
  /** Wzdłuż belki. */
  wzdluz: zWiez,
  /** Obrót przekroju nad podporą. */
  obrot: zWiez,
});
export type Wiezy = z.infer<typeof zWiezy>;

const WSPOLNE = {
  /** Czy podpora blokuje obrót belki wokół jej osi podłużnej. */
  blokujeSkrecanie: z.boolean(),
  /** Szerokość podparcia wzdłuż belki, mm. */
  szerokosc: wGranicach('oparcie'),
  /** Wymuszone osiadanie w dół, mm. */
  osiadanie: wGranicach('osiadanie'),
  /** Czy belka i podpora to jeden beton, jak żebro na podciągu albo belka na słupie. Wtedy moment nad podporą liczy się w jej licu. Brak = belka na niej leży. */
  zespolona: z.boolean().optional(),
  /** Jak daleko pręty wchodzą za lico podpory na końcu belki, mierzone po osi pręta razem z zagięciem, mm. Brak = szerokość podpory bez otuliny. */
  zakotwienie: wGranicach('zakotwienie').optional(),
  /** Obliczeniowa siła, którą kotwa trzyma belkę przy podporze, gdy ta chce się unieść, kN. Brak = podpora tylko podpiera. */
  kotwa: wGranicach('kotwa').optional(),
};
const MIEJSCE = { id, x: wGranicach('naBelce') };

export const zPodpora = z.object({
  ...MIEJSCE,
  wiezy: zWiezy,
  /** Jak podpora trzyma belkę w bok. Brak = tak samo jak w pionie, także z tą samą sztywnością. */
  wBok: z.object({ przesuw: zWiez, obrot: zWiez }).optional(),
  ...WSPOLNE,
});
export type Podpora = z.infer<typeof zPodpora>;

/** Połączenie dwóch części belki. Prawda = tego ruchu jedna część nie przekazuje drugiej, więc odpowiadająca mu siła jest tu zerowa. */
export const zPrzegub = z.object({
  id,
  x: wGranicach('naBelce'),
  zwalnia: z.object({
    /** Części przesuwają się względem siebie w poprzek: V = 0. */
    pion: z.boolean(),
    /** Rozsuwają się wzdłuż: N = 0. */
    wzdluz: z.boolean(),
    /** Obracają się względem siebie: M = 0. */
    obrot: z.boolean(),
  }),
});
export type PrzegubBelki = z.infer<typeof zPrzegub>;

// --- Nazwane zestawy ---

export type IdRodzajuPodpory =
  | 'przegubowaNieprzesuwna' | 'przegubowaPrzesuwna' | 'utwierdzenie' | 'utwierdzeniePrzesuwneWzdluz' | 'utwierdzeniePrzesuwneWPoprzek'
  | 'sprezysta' | 'utwierdzenieSprezyste';

export interface RodzajPodpory {
  nazwa: string;
  /** Druga nazwa z wykładów. */
  inaczej?: string;
  /** Jednym zdaniem, co trzyma, a co puszcza. */
  opis: string;
  /** Reakcje w obliczeniach. */
  reakcje: readonly ('V' | 'H' | 'M')[];
  wiezy: Wiezy;
}

/** Sztywność na start, w zaokrągleniu, gdy użytkownik wybierze podporę sprężystą: nasza belka leży na środku innej, 300 × 500 i 6 m, 48·EI/L³. */
const SZTYWNOSC_PODPORY = 20_000;
/** Słup 300 × 300 o wysokości 3 m z C30/37, przegubowy na drugim końcu, 3·EI/h, też w zaokrągleniu. */
const SZTYWNOSC_OBROTU = 20_000;

/** Kolejność z ekranu: od najczęstszych. */
export const RODZAJE_PODPOR = {
  przegubowaNieprzesuwna: {
    nazwa: 'Przegubowa nieprzesuwna', opis: 'Trzyma w pionie i wzdłuż. Belka może się na niej obrócić.', reakcje: ['V', 'H'],
    wiezy: { pion: 'zablokowany', wzdluz: 'zablokowany', obrot: 'wolny' },
  },
  przegubowaPrzesuwna: {
    nazwa: 'Przegubowa przesuwna', opis: 'Trzyma tylko w pionie. Belka może się na niej obrócić i przesunąć wzdłuż.', reakcje: ['V'],
    wiezy: { pion: 'zablokowany', wzdluz: 'wolny', obrot: 'wolny' },
  },
  utwierdzenie: {
    nazwa: 'Utwierdzenie', opis: 'Trzyma w pionie i wzdłuż i nie daje się belce obrócić.', reakcje: ['V', 'H', 'M'],
    wiezy: { pion: 'zablokowany', wzdluz: 'zablokowany', obrot: 'zablokowany' },
  },
  utwierdzeniePrzesuwneWzdluz: {
    nazwa: 'Utwierdzenie przesuwne wzdłuż', inaczej: 'teleskop', opis: 'Trzyma w pionie i nie daje się obrócić. Belka może się wysuwać wzdłuż.', reakcje: ['V', 'M'],
    wiezy: { pion: 'zablokowany', wzdluz: 'wolny', obrot: 'zablokowany' },
  },
  utwierdzeniePrzesuwneWPoprzek: {
    nazwa: 'Utwierdzenie przesuwne w poprzek', inaczej: 'łyżwa', opis: 'Trzyma wzdłuż i nie daje się obrócić. Koniec belki może jechać w górę i w dół.', reakcje: ['H', 'M'],
    wiezy: { pion: 'wolny', wzdluz: 'zablokowany', obrot: 'zablokowany' },
  },
  sprezysta: {
    nazwa: 'Podpora sprężysta', opis: 'Trzyma w pionie, ale ugina się pod naciskiem, jak belka oparta na drugiej belce.', reakcje: ['V'],
    wiezy: { pion: { sztywnosc: SZTYWNOSC_PODPORY }, wzdluz: 'wolny', obrot: 'wolny' },
  },
  utwierdzenieSprezyste: {
    nazwa: 'Utwierdzenie sprężyste', opis: 'Trzyma w pionie i wzdłuż, a obrót tylko hamuje, jak słup połączony z belką.', reakcje: ['V', 'H', 'M'],
    wiezy: { pion: 'zablokowany', wzdluz: 'zablokowany', obrot: { sztywnosc: SZTYWNOSC_OBROTU } },
  },
} as const satisfies Record<IdRodzajuPodpory, RodzajPodpory>;

export type IdRodzajuPrzegubu = 'przegub' | 'przegubPrzesuwny' | 'lyzwa' | 'teleskop';

export interface RodzajPrzegubu {
  nazwa: string;
  opis: string;
  /** Siły zerowe w tym miejscu. */
  zerowe: readonly ('M' | 'V' | 'N')[];
  zwalnia: PrzegubBelki['zwalnia'];
}

export const RODZAJE_PRZEGUBOW = {
  przegub: {
    nazwa: 'Przegub', opis: 'Części belki obracają się względem siebie. Moment jest tu zerowy.', zerowe: ['M'],
    zwalnia: { pion: false, wzdluz: false, obrot: true },
  },
  przegubPrzesuwny: {
    nazwa: 'Przegub przesuwny wzdłuż', opis: 'Jedna część leży na drugiej i może się po niej przesunąć, jak w belce Gerbera z podkładką.', zerowe: ['M', 'N'],
    zwalnia: { pion: false, wzdluz: true, obrot: true },
  },
  lyzwa: {
    nazwa: 'Łyżwa', opis: 'Części mijają się w poprzek, ale zostają równoległe. Siła poprzeczna jest tu zerowa.', zerowe: ['V'],
    zwalnia: { pion: true, wzdluz: false, obrot: false },
  },
  teleskop: {
    nazwa: 'Teleskop', opis: 'Części rozsuwają się wzdłuż belki. Siła podłużna jest tu zerowa.', zerowe: ['N'],
    zwalnia: { pion: false, wzdluz: true, obrot: false },
  },
} as const satisfies Record<IdRodzajuPrzegubu, RodzajPrzegubu>;

const sprezysty = (w: Wiez): boolean => typeof w === 'object';
/** Ruch sprężysty pasuje do zestawu bez względu na to, jaką ma sztywność. */
const taSama = (a: Wiez, b: Wiez): boolean => a === b || (sprezysty(a) && sprezysty(b));

/** Nazwa podpory. null = zestaw, którego nikt nie nazwał. Podpora sprężysta zostaje sobą także wtedy, gdy trzyma wzdłuż albo go puszcza. */
export function rodzajPodpory({ wiezy: w }: Pick<Podpora, 'wiezy'>): IdRodzajuPodpory | null {
  return (Object.keys(RODZAJE_PODPOR) as IdRodzajuPodpory[]).find((k) => {
    const r: Wiezy = RODZAJE_PODPOR[k].wiezy;
    return taSama(r.pion, w.pion) && taSama(r.obrot, w.obrot) && (taSama(r.wzdluz, w.wzdluz) || sprezysty(r.pion) || sprezysty(r.obrot));
  }) ?? null;
}

export const rodzajPrzegubu = ({ zwalnia: z }: Pick<PrzegubBelki, 'zwalnia'>): IdRodzajuPrzegubu | null =>
  (Object.keys(RODZAJE_PRZEGUBOW) as IdRodzajuPrzegubu[]).find((k) => {
    const r: PrzegubBelki['zwalnia'] = RODZAJE_PRZEGUBOW[k].zwalnia;
    return r.pion === z.pion && r.wzdluz === z.wzdluz && r.obrot === z.obrot;
  }) ?? null;

// --- O co pyta silnik ---

export const trzyma = (w: Wiez): boolean => w !== 'wolny';
/** 0 = wolny ruch, nieskończoność = pełna blokada. */
export const sztywnosc = (w: Wiez): number => (w === 'wolny' ? 0 : w === 'zablokowany' ? Infinity : w.sztywnosc);

type Trzymanie = Pick<Podpora, 'wiezy'>;
/** Belka leży na podporze i może się na niej obrócić: ściana murowana, podkładka, inna belka. Reakcja działa w osi podpory. */
export const oparta = ({ wiezy }: Trzymanie): boolean => trzyma(wiezy.pion) && !trzyma(wiezy.obrot);
/** Belka jest zespolona z podporą i dostaje od niej moment. Kończy się wtedy w jej licu, a pręty muszą wejść w głąb. */
export const zamocowana = ({ wiezy }: Trzymanie): boolean => trzyma(wiezy.obrot);

/** Czy przegub może stać dokładnie nad podporą. Nie może, gdy nie wiadomo, którą z rozłączonych części ona trzyma. */
export const przegubNadPodpora = ({ zwalnia: z }: Pick<PrzegubBelki, 'zwalnia'>, { wiezy: w, wBok }: Pick<Podpora, 'wiezy' | 'wBok'>): boolean =>
  !z.pion && !(z.obrot && (trzyma(w.obrot) || (wBok !== undefined && trzyma(wBok.obrot)))) && !(z.wzdluz && trzyma(w.wzdluz));

/** Podpory, na które schodzi siła poprzeczna. Łyżwa daje belce tylko moment. */
export const niosace = <T extends Trzymanie>(podpory: readonly T[]): T[] => podpory.filter((p) => trzyma(p.wiezy.pion));

// --- Zapis sprzed zestawów ---

const zDawnaPodpora = z.object({
  ...MIEJSCE,
  ...WSPOLNE,
  rodzaj: z.enum(['przegubowa', 'utwierdzenie']),
  wBok: z.enum(['przegubowa', 'utwierdzenie', 'wolna']).optional(),
  wzdluz: z.boolean().optional(),
});

const DAWNY_BOK = {
  przegubowa: { przesuw: 'zablokowany', obrot: 'wolny' }, utwierdzenie: { przesuw: 'zablokowany', obrot: 'zablokowany' }, wolna: { przesuw: 'wolny', obrot: 'wolny' },
} as const satisfies Record<string, NonNullable<Podpora['wBok']>>;

/**
 * Podpory z projektów zapisanych, gdy znały tylko dwa rodzaje. Wzdłuż trzymała wtedy pierwsza od lewej, chyba że ktoś podał inaczej,
 * więc w starym zapisie ta jedna jest nieprzesuwna, a pozostałe przesuwne.
 */
function zDawnych(podpory: unknown): unknown {
  const dawne = z.array(zDawnaPodpora).min(1).safeParse(podpory);
  if (!dawne.success) return podpory;
  const pierwsza = dawne.data.reduce((a, p, i, t) => (p.x < t[a]!.x ? i : a), 0);
  return dawne.data.map(({ rodzaj, wBok, wzdluz, ...reszta }, i): Podpora => ({
    ...reszta,
    wiezy: { pion: 'zablokowany', wzdluz: wzdluz ?? i === pierwsza ? 'zablokowany' : 'wolny', obrot: rodzaj === 'utwierdzenie' ? 'zablokowany' : 'wolny' },
    ...(wBok && { wBok: DAWNY_BOK[wBok] }),
  }));
}

export const zPodpory = z.preprocess(zDawnych, z.array(zPodpora).min(1).max(8));
