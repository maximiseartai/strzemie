import { poleKola } from '../przekroj/prety.ts';
import type { GatunekStali } from '../schemat.ts';
import { doMiejsc } from '../zapis.ts';
import { dlugoscPreta, type Ksztalt } from './ksztalt.ts';

export type RodzajPozycji = 'pret' | 'startowy' | 'strzemie' | 'spinka' | 'pretPolki';

export interface Sztuka {
  readonly rodzaj: RodzajPozycji;
  readonly srednica: number;
  readonly gatunek: GatunekStali;
  readonly ksztalt: Ksztalt;
  readonly zmienna?: readonly [najkrotszy: number, najdluzszy: number];
}

export interface Pozycja extends Sztuka {
  readonly nr: number;
  readonly dlugosc: number;
  readonly liczba: number;
  readonly dlugoscRazem: number;
  readonly masa: number;
}

export interface SumaSrednicy {
  readonly gatunek: GatunekStali;
  readonly srednica: number;
  readonly dlugosc: number;
  readonly masa: number;
}

export interface SpisStali {
  readonly pozycje: readonly Pozycja[];
  readonly sumy: readonly SumaSrednicy[];
  readonly masa: number;
}

const GESTOSC_KG_M3 = 7850;

export const masaPreta = (srednica: number, dlugosc: number): number => poleKola(srednica) * dlugosc * GESTOSC_KG_M3 * 1e-9;

export const masaMetra = (srednica: number): number => masaPreta(srednica, 1000);

const TNIE_CO_MM = 10;

export const dlugoscCiecia = (ksztalt: Ksztalt, srednica: number): number => Math.round(dlugoscPreta(ksztalt, srednica) / TNIE_CO_MM) * TNIE_CO_MM;

const klucz = ({ rodzaj, srednica, gatunek, ksztalt: k, zmienna }: Sztuka): string =>
  [rodzaj, srednica, gatunek, k.odcinki.join(','), k.katy.join(','), k.haki.poczatek?.prosty, k.haki.koniec?.prosty, k.srednicaOkregu, zmienna?.join('-')].join('/');

const KOLEJNOSC: readonly RodzajPozycji[] = ['pret', 'startowy', 'strzemie', 'spinka', 'pretPolki'];

const suma = (liczby: readonly number[]): number => liczby.reduce((s, v) => s + v, 0);

function sumyWedlugSrednic(pozycje: readonly Pozycja[]): SumaSrednicy[] {
  return [...Map.groupBy(pozycje, (p) => `${p.gatunek}/${p.srednica}`).values()]
    .map((lista): SumaSrednicy => ({ gatunek: lista[0]!.gatunek, srednica: lista[0]!.srednica, dlugosc: suma(lista.map((p) => p.dlugoscRazem)), masa: suma(lista.map((p) => p.masa)) }))
    .toSorted((a, b) => a.gatunek.localeCompare(b.gatunek) || a.srednica - b.srednica);
}

export function zlozSpis(sztuki: readonly (Sztuka & { readonly liczba: number })[]): SpisStali {
  const pozycje = [...Map.groupBy(sztuki, klucz).values()]
    .map((takie) => ({ ...takie[0]!, liczba: suma(takie.map((s) => s.liczba)), dlugosc: dlugoscCiecia(takie[0]!.ksztalt, takie[0]!.srednica) }))
    .toSorted((a, b) => KOLEJNOSC.indexOf(a.rodzaj) - KOLEJNOSC.indexOf(b.rodzaj) || b.dlugosc - a.dlugosc || b.srednica - a.srednica)
    .map((p, i): Pozycja => ({ ...p, nr: i + 1, dlugoscRazem: (p.liczba * p.dlugosc) / 1000, masa: p.liczba * masaPreta(p.srednica, p.dlugosc) }));

  return { pozycje, sumy: sumyWedlugSrednic(pozycje), masa: suma(pozycje.map((p) => p.masa)) };
}

export const numerSztuki = ({ pozycje }: SpisStali, sztuka: Sztuka): number => pozycje.find((p) => klucz(p) === klucz(sztuka))!.nr;

export interface WierszZestawienia {
  readonly pozycja: Pozycja;
  readonly wKolumnach: readonly (number | null)[];
}

export interface KolumnaZestawienia extends SumaSrednicy {
  readonly masaMetra: number;
}

export interface Zestawienie {
  readonly kolumny: readonly KolumnaZestawienia[];
  readonly wiersze: readonly WierszZestawienia[];
  readonly masa: number;
}

export const MIEJSCA_ZESTAWIENIA = { dlugosc: 2, masaMetra: 3, masa: 1 } as const;

export function zestawienieStali({ pozycje, sumy }: SpisStali): Zestawienie {
  const kolumny = sumy.map(({ gatunek, srednica, dlugosc: dokladna }): KolumnaZestawienia => {
    const [dlugosc, metr] = [doMiejsc(dokladna, MIEJSCA_ZESTAWIENIA.dlugosc), doMiejsc(masaMetra(srednica), MIEJSCA_ZESTAWIENIA.masaMetra)];

    return { gatunek, srednica, dlugosc, masaMetra: metr, masa: doMiejsc(dlugosc * metr, MIEJSCA_ZESTAWIENIA.masa) };
  });

  return {
    kolumny, masa: doMiejsc(suma(kolumny.map((k) => k.masa)), MIEJSCA_ZESTAWIENIA.masa),
    wiersze: pozycje.map((pozycja) => ({ pozycja, wKolumnach: kolumny.map((k) => (k.gatunek === pozycja.gatunek && k.srednica === pozycja.srednica ? pozycja.dlugoscRazem : null)) })),
  };
}
