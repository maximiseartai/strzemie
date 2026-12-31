/** Opis stropu, z którego belka zbiera obciążenie. Zapisany przy obciążeniu mówi, skąd wzięła się jego wartość. Obliczenia belki go nie czytają. */
import { wGranicach } from '../dane/granice.ts';
import { z } from 'zod';

/** Sposoby użytkowania z tablic 6.1, 6.3, 6.7 i 6.9 normy PN-EN 1991-1-1. */
export const UZYTKOWANIA = [
  'A-stropy', 'A-schody', 'A-balkony', 'B', 'C1', 'C2', 'C3', 'C4', 'C5', 'D1', 'D2', 'E1', 'F', 'G', 'H',
] as const;

const nazwa = z.string().min(1).max(80);

/** Warstwa z grubością albo gotowy strop, którego ciężar podaje producent. */
const zWarstwa = z.union([
  z.object({
    nazwa,
    /** mm. */
    grubosc: wGranicach('warstwa'),
    /** Ciężar objętościowy, kN/m³. */
    ciezar: wGranicach('ciezarWarstwy'),
  }),
  z.object({
    nazwa,
    /** kN/m². */
    g: wGranicach('naStropie'),
  }),
]);

const zRozklad = z.discriminatedUnion('rodzaj', [
  z.object({
    /** Płyta oparta na dwóch bokach. Obciążenie jest równomierne. */
    rodzaj: z.literal('pasmo'),
    /** Szerokość stropu, z której belka zbiera obciążenie, m. */
    szerokosc: wGranicach('szerokoscStropu'),
  }),
  z.object({
    /** Płyta oparta na czterech bokach. Obciążenie ma kształt trapezu albo trójkąta. */
    rodzaj: z.literal('krzyzowo'),
    /** Rozpiętość płyty w poprzek belki, m. Wzdłuż belki płyta sięga od podpory do podpory. */
    szerokosc: wGranicach('szerokoscStropu'),
    /** Czy taka sama płyta leży po obu stronach belki. */
    obustronnie: z.boolean(),
  }),
]);

export const zStrop = z.object({
  /** Wspólny dla wszystkich obciążeń z tego stropu. */
  id: z.string().min(1).max(30),
  nazwa,
  warstwy: z.array(zWarstwa).max(20),
  uzytkowanie: z.enum(UZYTKOWANIA),
  /** Charakterystyczne obciążenie użytkowe, kN/m². */
  q: wGranicach('naStropie'),
  /** Obciążenie zastępcze od lekkich ścianek, które można przestawić, kN/m². */
  scianki: wGranicach('naStropie'),
  /** Czy zmniejszyć obciążenie użytkowe współczynnikiem αA. Brak = nie. */
  redukcja: z.boolean().optional(),
  rozklad: zRozklad,
});

/** Pole obciążenia zebranego ze stropu. Każde nosi cały opis, więc żadne nie traci rachunku, gdy pozostałe znikną. */
export const zZeStropu = z.object({ czesc: z.enum(['stale', 'zmienne']), strop: zStrop });

export type Uzytkowanie = (typeof UZYTKOWANIA)[number];
export type Warstwa = z.infer<typeof zWarstwa>;
export type Strop = z.infer<typeof zStrop>;
export type ZeStropu = z.infer<typeof zZeStropu>;
