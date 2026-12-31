import { E_MPA, G_MPA, type GatunekStali } from './gatunki.ts';
import type { PrzekrojDwuteowy } from './przekroj.ts';
import type { PrzekrojStalowy } from './przekroj-stalowy.ts';
import type { KrzywaWyboczenia } from './wychylenie.ts';

export const IMPERFEKCJA_WYBOCZENIA = { a0: 0.13, a: 0.21, b: 0.34, c: 0.49, d: 0.76 } as const satisfies Record<KrzywaWyboczenia, number>;

const PLASKI_POCZATEK = 0.2;

const SMUKLY_OD = 1.2;

export interface Wyboczenie {
  Ncr: number;
  lambda: number;
  krzywa: KrzywaWyboczenia;
  fi: number;
  chi: number;
}

export function krzywaWyboczeniaWPionie({ h, b, tf }: Pick<PrzekrojDwuteowy, 'h' | 'b' | 'tf'>, gatunek: GatunekStali): KrzywaWyboczenia {
  const wysokowytrzymala = gatunek === 'S460';

  if (h / b > SMUKLY_OD) return tf <= 40 ? (wysokowytrzymala ? 'a0' : 'a') : wysokowytrzymala ? 'a' : 'b';

  return tf <= 100 ? (wysokowytrzymala ? 'a' : 'b') : wysokowytrzymala ? 'c' : 'd';
}

export function wyboczenie(NRk: number, Ncr: number, krzywa: KrzywaWyboczenia): Wyboczenie {
  const lambda = Math.sqrt(NRk / Ncr);
  const fi = 0.5 * (1 + IMPERFEKCJA_WYBOCZENIA[krzywa] * (lambda - PLASKI_POCZATEK) + lambda ** 2);

  return { Ncr, lambda, krzywa, fi, chi: lambda <= PLASKI_POCZATEK ? 1 : Math.min(1, 1 / (fi + Math.sqrt(fi ** 2 - lambda ** 2))) };
}

export const silaEulera = (I: number, dlugosc: number): number => (Math.PI ** 2 * E_MPA * I) / dlugosc ** 2;

const doSrodkaScinania = (p: PrzekrojStalowy): number => ('doSrodkaScinania' in p ? p.doSrodkaScinania : 0);

export const promienBiegunowy2 = (p: PrzekrojStalowy): number => (p.Iy + p.Iz) / p.A + doSrodkaScinania(p) ** 2;

export const polaczNiezalezne = (a: number, b: number): number => 1 / (1 / a + 1 / b);

export const silaSkretna = (p: PrzekrojStalowy, dlugosc: number): number => (G_MPA * p.It + (Math.PI ** 2 * E_MPA * p.Iw) / dlugosc ** 2) / promienBiegunowy2(p);

export const momentKrytycznyStaly = ({ Iz, It, Iw }: Pick<PrzekrojStalowy, 'Iz' | 'It' | 'Iw'>, dlugosc: number): number => {
  const euler = silaEulera(Iz, dlugosc);

  return euler * Math.sqrt(Iw / Iz + (G_MPA * It) / euler);
};
