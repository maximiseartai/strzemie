/** Zestawianie porównań w tematy, wspólne dla książek i bibliotek. */
import type { Porownanie, Temat } from '../../aplikacja/web/src/sprawdzenie/typy.ts';

/** Cztery cyfry znaczące: więcej nie podaje żadne źródło, a krótszy plik łatwiej porównać z poprzednim. */
export const zaokraglij = (v: number, cyfry = 4): number => Number(v.toPrecision(cyfry));

export interface Pomiar { porownanie: Porownanie; tolerancja: number }

export function temat(nazwa: string, pomiary: readonly Pomiar[], pokaz = Infinity): Temat {
  const r = pomiary.map((p) => Math.abs(p.porownanie.roznica));
  const tolerancje = pomiary.map((p) => p.tolerancja);
  const kolejnosc = pokaz === Infinity ? pomiary : [...pomiary].sort((a, b) => Math.abs(b.porownanie.roznica) - Math.abs(a.porownanie.roznica));
  return {
    nazwa,
    liczba: pomiary.length,
    srednia: zaokraglij(r.reduce((s, v) => s + v, 0) / r.length),
    najwieksza: zaokraglij(Math.max(...r)),
    tolerancja: [Math.min(...tolerancje), Math.max(...tolerancje)],
    porownania: kolejnosc.slice(0, pokaz).map(({ porownanie: p }) => ({ ...p, zrodlo: zaokraglij(p.zrodlo), program: zaokraglij(p.program), roznica: zaokraglij(p.roznica) })),
  };
}

export function policzPowody(powody: readonly string[]): { powod: string; liczba: number }[] {
  const ile = new Map<string, number>();
  for (const p of powody) ile.set(p, (ile.get(p) ?? 0) + 1);
  return [...ile].map(([powod, liczba]) => ({ powod, liczba })).sort((a, b) => b.liczba - a.liczba);
}
