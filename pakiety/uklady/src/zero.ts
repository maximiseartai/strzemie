import { osOdksztalcona, type Policzony } from './wyniki.ts';
import type { Stan } from './statyka/rozwiaz.ts';

export const ZNIKOME = 1e-6;

export const bezResztek = (v: number, skala: number): number => (Math.abs(v) <= ZNIKOME * skala ? 0 : v);

export const najwiekszyModul = (wartosci: Iterable<number>): number => {
  let naj = 0;

  for (const v of wartosci) naj = Math.max(naj, Math.abs(v));

  return naj;
};

export function bezResztekRazem(wartosci: readonly number[]): number[] {
  const skala = najwiekszyModul(wartosci);

  return wartosci.map((v) => bezResztek(v, skala));
}

function rozmiar({ model: { wezly } }: Policzony): number {
  const rozpietosc = (os: 'x' | 'y' | 'z') => {
    const polozenia = wezly.map((w) => w[os]);

    return Math.max(...polozenia) - Math.min(...polozenia);
  };

  return Math.hypot(rozpietosc('x'), rozpietosc('y'), rozpietosc('z'));
}

function silaOdPrzesuniecia(wynik: Policzony, { ruch }: Stan): number {
  const { prety } = wynik.model;
  const L = rozmiar(wynik);
  const najsztywniejszy = najwiekszyModul(prety.map(({ cechy }) => cechy.E * cechy.I));
  const najdalej = najwiekszyModul(ruch.map((v, i) => (i % 6 < 3 ? v : v * L)));

  return (12 * najsztywniejszy * najdalej) / L ** 2;
}

export function skalaSil(wynik: Policzony, stan: Stan): number {
  const wlasna = Math.max(najwiekszyModul(stan.konce), najwiekszyModul(stan.reakcje));

  return wlasna <= ZNIKOME * silaOdPrzesuniecia(wynik, stan) ? Infinity : wlasna;
}

export interface SkalaRuchu {
  przesuniecie: number;
  obrot: number;
}

export function skalaRuchu(wynik: Policzony, stan: Stan): SkalaRuchu {
  const L = rozmiar(wynik);
  const wezlow = najwiekszyModul(stan.ruch.map((v, i) => (i % 6 < 3 ? v : v * L)));
  const pretow = najwiekszyModul(wynik.model.prety.map(({ nr }) => najwiekszyModul(osOdksztalcona(wynik, stan, nr)) / 1000));
  const przesuniecie = Math.max(wezlow, pretow);

  return { przesuniecie, obrot: przesuniecie / L };
}
