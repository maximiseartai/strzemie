/** Nazwy arkuszy i nagłówków SAF 2.2.0 oraz czytanie wierszy po nagłówku. Opis: https://www.saf.guide. */
import type { IdOddzialywania } from '@strzemie/silnik';
import type { Ruch } from '@strzemie/uklady';
import type { Arkusz, Komorka } from '../xlsx.ts';

export const WERSJA_SAF = '2.2.0';
/** SAF trzyma masę, a my ciężar. m/s². */
export const G = 9.81;

/** Zbiera wiersze arkusza i ustawia je pod nagłówkami w kolejności pierwszego użycia. */
export type Wiersz = Record<string, Komorka | undefined>;
export function arkusz(nazwa: string, naglowki: readonly string[], wiersze: readonly Wiersz[]): Arkusz {
  return { nazwa, wiersze: [[...naglowki], ...wiersze.map((w) => naglowki.map((n) => w[n]))] };
}

/** „Coordinate X [m]” i „coordinate x” to ta sama kolumna: jednostki daje arkusz Model, a wielkość liter bywa różna. */
export const klucz = (naglowek: string): string => naglowek.replace(/\[.*$|\(.*$/, '').replace(/\s+/g, '').toLowerCase();

export interface WierszSaf {
  /** Pusty napis = nie ma. */
  tekst(naglowek: string): string;
  /** Małymi literami i bez odstępów, bo tak różnią się programy: „Z by vector” i „z by vector”. */
  wybor(naglowek: string): string;
  liczba(naglowek: string): number | undefined;
  lista(naglowek: string): string[];
}

export function wierszeSaf(arkusze: readonly Arkusz[], nazwa: string): WierszSaf[] {
  const a = arkusze.find((q) => q.nazwa.toLowerCase() === nazwa.toLowerCase());
  if (!a) return [];
  const [naglowki = [], ...reszta] = a.wiersze;
  const kolumny = new Map(Array.from(naglowki, (n, i) => [klucz(String(n ?? '')), i]));
  return reszta.map((w): WierszSaf => {
    const tekst = (n: string) => String(w[kolumny.get(klucz(n)) ?? -1] ?? '').trim();
    return {
      tekst,
      wybor: (n) => tekst(n).replace(/\s+/g, '').toLowerCase(),
      liczba: (n) => {
        const t = tekst(n);
        const v = Number(t.replace(',', '.'));
        return t === '' || !Number.isFinite(v) ? undefined : v;
      },
      lista: (n) => tekst(n).split(/[;|]/).map((v) => v.trim()).filter(Boolean),
    };
  }).filter((w) => w.tekst('Name') !== '' || w.tekst('Member') !== '' || w.tekst('Result on') !== '');
}

/** Arkusze Project i Model mają nazwy w pierwszej kolumnie, a wartości w drugiej. */
export function wlasciwosci(arkusze: readonly Arkusz[], nazwa: string): Map<string, string> | null {
  const a = arkusze.find((q) => q.nazwa.toLowerCase() === nazwa.toLowerCase());
  return a ? new Map(a.wiersze.map(([n, v]) => [klucz(String(n ?? '')), String(v ?? '').trim()])) : null;
}

/** Kolumny więzi podpory. SAF ma Y od czytelnika i Z w górę, więc nasz ruch y to ich uz, a obrót w płaszczyźnie rysunku to fiy. */
export const WIEZI_SAF = {
  x: ['ux', 'Stiffness X [MN/m]'], z: ['uy', 'Stiffness Y [MN/m]'], y: ['uz', 'Stiffness Z [MN/m]'],
  wokolX: ['fix', 'Stiffness Fix [MNm/rad]'], wokolZ: ['fiy', 'Stiffness Fiy [MNm/rad]'], wokolY: ['fiz', 'Stiffness Fiz [MNm/rad]'],
} as const satisfies Record<Ruch, readonly [string, string]>;
/** To samo na końcu pręta: `pion` to wysokość przekroju, czyli ich z. */
export const RUCH_KONCA = { x: 'wzdluz', y: 'pion', z: 'bok', wokolX: 'skret', wokolY: 'obrotWBok', wokolZ: 'obrot' } as const;

/** Rodzaj obciążenia zmiennego według arkusza StructuralLoadGroup. Pole przyjmuje dowolny napis, a te pierwsze są z opisu formatu. */
export const RODZAJE_ZMIENNYCH: Record<Exclude<IdOddzialywania, 'G' | 'wyjatkowe'>, string> = {
  A: 'Domestic', B: 'Offices', C: 'Congregation', D: 'Shopping', E: 'Storage', F: 'Vehicle < 30kN', Gp: 'Vehicle > 30kN', H: 'Roofs',
  suwnica: 'Crane', snieg: 'Snow', sniegGory: 'Snow above 1000 m', wiatr: 'Wind', temperatura: 'Temperature',
};
