/**
 * Dane hali do śniegu i wiatru. Strefę podaje użytkownik, program jej nie zgaduje.
 *
 * Jednostki: m, stopnie, kN/m². Wymiary w osiach ramy. Lewa i prawa strona są takie jak na rysunku ramy.
 */
import { z } from 'zod';

const dodatnia = z.number().positive();

export const TERENY_SNIEGU = ['wystawiony', 'normalny', 'osloniety'] as const;
export type TerenSniegu = (typeof TERENY_SNIEGU)[number];

export const TERENY_WIATRU = ['0', 'I', 'II', 'III', 'IV'] as const;
export type TerenWiatru = (typeof TERENY_WIATRU)[number];

export const zDach = z.discriminatedUnion('rodzaj', [
  z.object({ rodzaj: z.literal('plaski') }),
  z.object({ rodzaj: z.literal('jednospadowy'), spadek: dodatnia.lt(90), wyzej: z.enum(['lewa', 'prawa']) }),
  z.object({ rodzaj: z.literal('dwuspadowy'), spadek: dodatnia.lt(90) }),
]);
export type Dach = z.infer<typeof zDach>;

export const zDaneHali = z.object({
  /** Wysokość miejsca nad poziomem morza. */
  wysokoscNpm: z.number().min(-10).max(2500),
  snieg: z.object({
    strefa: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]),
    teren: z.enum(TERENY_SNIEGU),
    /** Dach, przez który ucieka ciepło: U w W/(m²K) i temperatura pod nim w °C. Brak = C_t = 1. */
    cieplyDach: z.object({ U: dodatnia, temperatura: z.number() }).optional(),
  }),
  wiatr: z.object({
    strefa: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    teren: z.enum(TERENY_WIATRU),
    /** Skąd ciśnienie szczytowe: z c_e z tablicy NA.3 albo ze wzoru (4.8). Załącznik krajowy dopuszcza oba. Brak = `tablica`. */
    cisnienie: z.enum(['tablica', 'wzor']).optional(),
    /** c_dir, jeden dla wszystkich kierunków. Brak = 1, po bezpiecznej stronie. */
    kierunkowy: z.number().min(0.7).max(1).optional(),
    /** Współczynniki c_pi, każdy daje osobne schematy. Brak = +0,2 i −0,3, jak przy nieznanych otworach. */
    wewnetrzne: z.array(z.number().min(-1.5).max(1)).min(1).max(4).optional(),
    /** Mniejsze D i E, bo największe parcie i ssanie nie zdarzają się naraz, 7.2.2(3). Brak = nie. */
    brakKorelacji: z.boolean().optional(),
  }),
  hala: z.object({
    /** W płaszczyźnie ramy. */
    rozpietosc: dodatnia,
    /** Wzdłuż hali, między ścianami szczytowymi. */
    dlugosc: dodatnia,
    /** Od ziemi do okapu, a w dachu jednospadowym do niższego. */
    okap: dodatnia,
    dach: zDach,
    /** O ile attyka wystaje nad brzeg dachu, dookoła hali. Brak = nie ma. */
    attyka: dodatnia.optional(),
    /** Odległość między ramami. */
    rozstaw: dodatnia,
    /** Odległość tej ramy od bliższej ściany szczytowej. 0 = rama skrajna. Brak = środek hali. */
    odSzczytu: z.number().nonnegative().optional(),
  }),
}).superRefine(({ hala }, ctx) => {
  if (hala.rozstaw > hala.dlugosc) ctx.addIssue({ code: 'custom', path: ['hala', 'rozstaw'], message: 'Ramy stoją dalej od siebie, niż hala ma długości.' });
  if ((hala.odSzczytu ?? 0) > hala.dlugosc / 2) ctx.addIssue({ code: 'custom', path: ['hala', 'odSzczytu'], message: 'Podaj odległość od bliższego szczytu, najwyżej połowę długości hali.' });
});
export type DaneHali = z.infer<typeof zDaneHali>;

/** Wymiary, które wynikają z danych i są wspólne dla śniegu i wiatru. */
export interface Bryla {
  rozpietosc: number;
  dlugosc: number;
  /** Najwyższy punkt dachu nad ziemią. */
  h: number;
  attyka: number;
  /** Stopnie. */
  spadek: number;
  scianaLewa: number;
  scianaPrawa: number;
  /** Pasmo hali, z którego zbiera rama, od bliższego szczytu. */
  pasmo: readonly [number, number];
  /** Jego szerokość. */
  a: number;
}

export function bryla({ hala: { rozpietosc, dlugosc, okap, dach, attyka = 0, rozstaw, odSzczytu = dlugosc / 2 } }: DaneHali): Bryla {
  const spadek = dach.rodzaj === 'plaski' ? 0 : dach.spadek;
  const wzrost = Math.tan((spadek * Math.PI) / 180) * (dach.rodzaj === 'dwuspadowy' ? rozpietosc / 2 : rozpietosc);
  const h = okap + wzrost;
  const wyzsza = (strona: 'lewa' | 'prawa') => (dach.rodzaj === 'jednospadowy' && dach.wyzej === strona ? h : okap);
  const pasmo = [Math.max(0, odSzczytu - rozstaw / 2), Math.min(dlugosc, odSzczytu + rozstaw / 2)] as const;
  return { rozpietosc, dlugosc, h, attyka, spadek, scianaLewa: wyzsza('lewa'), scianaPrawa: wyzsza('prawa'), pasmo, a: pasmo[1] - pasmo[0] };
}
