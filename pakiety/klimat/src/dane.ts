/**
 * Dane hali do śniegu i wiatru. Strefę podaje użytkownik, program jej nie zgaduje.
 *
 * Jednostki: m, stopnie, kN/m². Wymiary w osiach ramy. Lewa i prawa strona są takie jak na rysunku ramy.
 */
import { zUstawieniaKlimatu } from '@strzemie/uklady';
import { z } from 'zod';

const zSpadek = z.number().gt(0).lt(90);

const zWymiarHali = z.number().gt(0).max(1000);

export const zDach = z.discriminatedUnion('rodzaj', [
  z.object({ rodzaj: z.literal('plaski') }),
  z.object({ rodzaj: z.literal('jednospadowy'), spadek: zSpadek, wyzej: z.enum(['lewa', 'prawa']) }),
  z.object({ rodzaj: z.literal('dwuspadowy'), spadek: zSpadek }),
]);
export type Dach = z.infer<typeof zDach>;

const { hala: zHalaBezRamy, ...zMiejsce } = zUstawieniaKlimatu.omit({ pominiete: true }).shape;
export const zDaneHali = z.object({
  ...zMiejsce,
  hala: zHalaBezRamy.extend({ rozpietosc: zWymiarHali, okap: zWymiarHali, dach: zDach }),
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
