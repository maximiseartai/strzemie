import { wymagane } from '@strzemie/silnik/wspolne';

export type Wielomian = readonly number[];

export type NazwaSily = 'N' | 'Vz' | 'Vy' | 'My' | 'Mz' | 'T';

export interface PrzedzialSil {
  odM: number;
  dlugoscM: number;
  sily: Readonly<Record<NazwaSily, Wielomian>>;
}

export interface PodporaPreta {
  xM: number;
  reakcjaKN: number;
  szerokoscMm?: number;
  naKoncu: boolean;
}

export interface KrytyczneRamy {
  wPionie: number;
  wBok: number;
}

export interface ZestawSilPreta {
  nazwa: string;
  przedzialy: readonly PrzedzialSil[];
  podpory?: readonly PodporaPreta[];
  krytyczneRamyKN?: KrytyczneRamy;
}

export const MM = 1000;

export const KN = 1000;

export const KNM = 1e6;

const SKALA = { N: KN, Vz: KN, Vy: KN, My: KNM, Mz: KNM, T: KNM } as const satisfies Record<NazwaSily, number>;

const wartosc = (w: Wielomian, t: number): number => w.reduceRight((suma, a) => suma * t + a, 0);

const pochodna = (w: Wielomian): Wielomian => w.slice(1).map((a, i) => a * (i + 1));

export const silaW = ({ sily, odM }: PrzedzialSil, co: NazwaSily, xMm: number): number => SKALA[co] * wartosc(sily[co], xMm / MM - odM);

export function przedzialW({ przedzialy }: ZestawSilPreta, xMm: number): PrzedzialSil {
  return wymagane(przedzialy.findLast((p) => xMm >= p.odM * MM) ?? przedzialy[0], 'przedział sił pręta');
}

export const obciazenieW = (p: PrzedzialSil, xMm: number): number => -wartosc(pochodna(p.sily.Vz), xMm / MM - p.odM);

export interface SkokSily {
  x: number;
  P: number;
}

export const silySkupione = ({ przedzialy }: ZestawSilPreta): SkokSily[] => przedzialy.slice(1).flatMap((p, i) => {
  const przed = wymagane(przedzialy[i], 'poprzedni przedział');
  const x = p.odM * MM;
  const P = silaW(przed, 'Vz', x) - silaW(p, 'Vz', x);

  return Math.abs(P) > 1e-6 * KN ? [{ x, P }] : [];
});
