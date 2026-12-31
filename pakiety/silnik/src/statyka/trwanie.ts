import type { IdOddzialywania } from '../schemat.ts';

export interface GrupaTrwania {
  dzialania: ReadonlySet<IdOddzialywania> | 'wszystkie';
  waga: number;
}

export type WagaKombinacji = readonly [GrupaTrwania, ...GrupaTrwania[]];

export const BEZ_WAGI: GrupaTrwania = { dzialania: 'wszystkie', waga: 1 };

export const JEDNAKOWA: WagaKombinacji = [BEZ_WAGI];

export const nalezyDoGrupy = ({ dzialania }: GrupaTrwania, dzialanie: IdOddzialywania): boolean => dzialania === 'wszystkie' || dzialania.has(dzialanie);
