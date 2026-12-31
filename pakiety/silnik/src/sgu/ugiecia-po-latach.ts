import { zbudujModel } from '../model.ts';
import { wymagane } from '../wymagane.ts';
import type { Projekt } from '../schemat.ts';
import { silyBelki, type Przypadek } from '../statyka/belka.ts';
import { najgorszeUgiecia, przyrostUgiecia } from './index.ts';
import { sciankiNaBelce } from './scianki.ts';
import { przygotujUzytkowanie } from './uklady.ts';

export interface PrzyrostPoSciankach {
  readonly mm: number;
  readonly granicaMm: number;
  readonly mianownik: number;
  readonly podane: boolean;
}

export interface UgieciePoLatach {
  readonly numerPrzesla: number;
  readonly xM: number;
  readonly mm: number;
  readonly wGore: boolean;
  readonly granicaMm: number;
  readonly mianownik: number;
  readonly rozpietoscM: number;
  readonly wysokoscM: number;
  readonly przyrost: PrzyrostPoSciankach | null;
}

export function ugieciaPoLatach(projekt: Projekt, zUkladu: readonly Przypadek[]): UgieciePoLatach[] | null {
  const model = zbudujModel(projekt, undefined, { N: Boolean(zUkladu[0]?.sily.N), bok: Boolean(zUkladu[0]?.sily.bok) });
  const statyka = silyBelki(model, zUkladu);

  if (!statyka.ok) return null;

  const { przesla, przyrosty } = najgorszeUgiecia(przygotujUzytkowanie(model, statyka.wartosc));
  const scianki = sciankiNaBelce(projekt);

  return przesla.map((p, nr): UgieciePoLatach => {
    const przyrost = przyrosty[nr];

    return {
      numerPrzesla: p.numer, xM: wymagane(model.x[p.stacja], 'stacja największego ugięcia'), mm: Math.abs(p.w), wGore: p.w < 0, granicaMm: p.granica, mianownik: projekt.parametry.ugiecieGraniczne,
      rozpietoscM: p.L, wysokoscM: model.geometria.h / 1000,
      przyrost: przyrost && scianki ? { mm: przyrostUgiecia(przyrost), granicaMm: przyrost.granica, mianownik: scianki.n, podane: przyrost.podane } : null,
    };
  });
}
