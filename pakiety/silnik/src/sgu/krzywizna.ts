/**
 * Krzywizna średnia belki zarysowanej, 7.4.3. W rysie pracuje sama stal, a między rysami pomaga jej beton,
 * więc prawdziwa krzywizna leży między fazą I (beton cały) a fazą II (beton pęknięty). N, mm, MPa.
 */
import type { Odpowiedz } from './odpowiedz.ts';
import type { PunktRownowagi } from './rownowaga.ts';

/** Współczynnik β ze wzoru (7.19): ile z pomocy betonu zostaje. */
export const BETA = { krotkotrwale: 1, dlugotrwale: 0.5 } as const;

/** Udział fazy II (7.19). Dla przekroju niezarysowanego zero. */
export const zeta = (M: number, Mcr: number, beta: number): number => (M <= Mcr ? 0 : 1 - beta * (Mcr / M) ** 2);

/** Krzywizna od skurczu (7.21), 1/mm. `yOsi` i `I` opisują fazę, w której liczymy. */
export function krzywiznaSkurczu(
  { przekroj: { prety }, alfaE }: Pick<Odpowiedz, 'przekroj' | 'alfaE'>, epsCs: number, faza: { yOsi: number; I: number },
): number {
  const S = prety.reduce((s, p) => s + p.As * (faza.yOsi - p.y), 0);
  return (epsCs * alfaE * S) / faza.I;
}

export interface Obciazenie {
  beta: number;
  /** Największy moment w historii, Nmm. Rysa po odciążeniu zostaje, więc to on mówi, jak bardzo przekrój jest zarysowany. */
  Mrys: number;
  /** Skurcz, który zdążył zajść. Uwzględniamy go tylko przy prawach liniowych. */
  epsCs: number;
}

/**
 * Krzywizna średnia, 1/mm, w układzie strony rozciąganej. Po uplastycznieniu stali beton między rysami pomaga
 * już tylko tyle, ile pomagał w chwili jego rozpoczęcia.
 * @param punkt stan w rysie
 */
export function krzywiznaSrednia(o: Odpowiedz, punkt: PunktRownowagi, obciazenie: Obciazenie): number {
  const { plyniecie, Mcr } = o;

  if (!plyniecie || punkt.kappa < plyniecie.kappa) return skladoweKrzywizny(o, punkt, obciazenie).srednia;

  return punkt.kappa - (1 - zeta(plyniecie.M, Mcr, obciazenie.beta)) * (plyniecie.kappa - plyniecie.M / (o.Ec * o.fazaI.I));
}

export interface SkladoweKrzywizny {
  readonly k1: number;
  readonly k2: number;
  readonly z: number;
  readonly srednia: number;
}

export function skladoweKrzywizny(o: Odpowiedz, punkt: PunktRownowagi, { beta, Mrys, epsCs }: Obciazenie): SkladoweKrzywizny {
  const { Mcr } = o;
  const EI1 = o.Ec * o.fazaI.I;
  const { M } = punkt;
  let k1 = M / EI1;
  let k2 = punkt.kappa;
  if (epsCs !== 0 && o.fazaII) {
    k1 += krzywiznaSkurczu(o, epsCs, { yOsi: o.fazaI.yc, I: o.fazaI.I });
    k2 += krzywiznaSkurczu(o, epsCs, o.fazaII);
  }
  const z = zeta(Mrys, Mcr, beta);

  return { k1, k2, z, srednia: z * k2 + (1 - z) * k1 };
}

/**
 * O ile rośnie krzywizna średnia, gdy moment rośnie o 1 Nmm, a rysy zostają takie, jakie są, 1/(N·mm²). Zarysowany przekrój jest
 * kilka razy bardziej podatny od całego. Po uplastycznieniu to podatność sieczna.
 */
export function podatnoscSrednia({ Ec, fazaI, fazaII, Mcr, plyniecie }: Odpowiedz, { M, kappa }: PunktRownowagi, { beta, Mrys }: Pick<Obciazenie, 'beta' | 'Mrys'>): number {
  const k1 = 1 / (Ec * fazaI.I);
  const wRysie = fazaII ? 1 / (Ec * fazaII.I) : M > 0 ? kappa / M : k1;
  if (plyniecie && kappa >= plyniecie.kappa) return wRysie;
  const z = zeta(Mrys, Mcr, beta);
  return z * wRysie + (1 - z) * k1;
}
