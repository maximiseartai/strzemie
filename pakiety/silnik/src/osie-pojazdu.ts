import type { Obciazenie } from './schemat.ts';

type Pojazd = Pick<Extract<Obciazenie, { rodzaj: 'pojazd' }>, 'x' | 'osie'>;

export interface OsPozaPretem {
  readonly nr: number;
  readonly przedPoczatkiemM: number;
  readonly zaKoncemM: number;
}

export const LUZ_OSI_M = 0.01;

export const osiePozaPretem = ({ x, osie }: Pojazd, dlugoscM: number): OsPozaPretem[] => osie.flatMap(({ dx }, i) => {
  const [przedPoczatkiemM, zaKoncemM] = [Math.max(0, -(x + dx)), Math.max(0, x + dx - dlugoscM)];

  return Math.max(przedPoczatkiemM, zaKoncemM) > LUZ_OSI_M ? [{ nr: i + 1, przedPoczatkiemM, zaKoncemM }] : [];
});
