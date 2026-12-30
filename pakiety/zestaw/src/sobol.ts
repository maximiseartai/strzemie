/**
 * Ciąg Sobola z jawnym ziarnem. Równomiernie pokrywa zakres i pozwala policzyć punkt o dowolnym numerze bez poprzednich,
 * więc kilka wątków dostaje rozłączne kawałki tego samego ciągu.
 */

/** Wielomiany i liczby początkowe Joe i Kuo (2008), zestaw D(6), pierwsze 13 wymiarów. Pierwszy wymiar to ciąg van der Corputa. */
const WYMIARY: readonly { wielomian: number; m: readonly number[] }[] = [
  { wielomian: 1, m: [] },
  { wielomian: 3, m: [1] },
  { wielomian: 7, m: [1, 3] },
  { wielomian: 11, m: [1, 3, 1] },
  { wielomian: 13, m: [1, 1, 1] },
  { wielomian: 19, m: [1, 1, 3, 3] },
  { wielomian: 25, m: [1, 3, 5, 13] },
  { wielomian: 37, m: [1, 1, 5, 5, 17] },
  { wielomian: 41, m: [1, 1, 5, 5, 5] },
  { wielomian: 47, m: [1, 1, 7, 11, 19] },
  { wielomian: 55, m: [1, 1, 5, 1, 1] },
  { wielomian: 59, m: [1, 1, 1, 3, 11] },
  { wielomian: 61, m: [1, 3, 5, 5, 31] },
];

export const LICZBA_WYMIAROW = WYMIARY.length;
const BITY = 32;

const KIERUNKI = WYMIARY.map(({ wielomian, m: poczatkowe }) => {
  const s = poczatkowe.length;
  const m = [...poczatkowe];
  for (let i = s; i < BITY; i++) {
    let v = s === 0 ? 1 : m[i - s]! ^ (m[i - s]! * 2 ** s);
    for (let k = 1; k < s; k++) if ((wielomian >> (s - k)) & 1) v ^= m[i - k]! * 2 ** k;
    m.push(v >>> 0);
  }
  return Uint32Array.from(m, (v, i) => v * 2 ** (BITY - 1 - i));
});

/** Prosty generator liczb 32-bitowych (splitmix32). Służy tylko do przesunięcia ciągu i do kolejności rekordów. */
export function losowe32(ziarno: number): () => number {
  let stan = ziarno >>> 0;
  return () => {
    stan = (stan + 0x9e3779b9) >>> 0;
    let v = stan;
    v = Math.imul(v ^ (v >>> 16), 0x21f0aaad);
    v = Math.imul(v ^ (v >>> 15), 0x735a2d97);
    return (v ^ (v >>> 15)) >>> 0;
  };
}

/**
 * Punkt o numerze `nr` w kostce [0, 1)^13. Ziarno przesuwa cały ciąg (digital shift), co zachowuje jego równomierność.
 * Bez ziarna to czysty ciąg Sobola.
 */
export function ciagSobola(ziarno?: number): (nr: number) => number[] {
  const losuj = ziarno === undefined ? () => 0 : losowe32(ziarno);
  const przesuniecia = KIERUNKI.map(() => losuj());
  return (nr) => {
    const gray = (nr ^ (nr >>> 1)) >>> 0;
    return KIERUNKI.map((v, wymiar) => {
      let x = przesuniecia[wymiar]!;
      for (let bit = 0; gray >>> bit; bit++) if ((gray >>> bit) & 1) x ^= v[bit]!;
      return (x >>> 0) / 2 ** BITY;
    });
  };
}
