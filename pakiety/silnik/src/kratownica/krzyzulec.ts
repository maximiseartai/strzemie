import { niPrim, type BetonKratownicy } from './wezel.ts';

export const CZESC_W_POPRZEK = 0.6;

const ODCIAZENIE_OD_DOCISKU = 0.7;

export const wytrzymaloscKrzyzulca = ({ fck, fcd }: BetonKratownicy, wPoprzek: 'rozciagany' | 'nierozciagany'): number =>
  (wPoprzek === 'rozciagany' ? CZESC_W_POPRZEK * niPrim(fck) * fcd : fcd);

export interface BokiWezla {
  readonly docisk: number;
  readonly wysokosc: number;
}

export interface Nachylenie {
  readonly sin: number;
  readonly cos: number;
}

export const szerokoscKrzyzulca = ({ docisk, wysokosc }: BokiWezla, { sin, cos }: Nachylenie): number => docisk * sin + wysokosc * cos;

export interface PoleKrzyzulca {
  readonly przyWezle: number;
  readonly miejsce: number;
  readonly dlugosc: number;
}

export function rozrywanie(sila: number, { przyWezle, miejsce, dlugosc }: PoleKrzyzulca): number {
  const polowa = dlugosc / 2;
  const udzial = miejsce <= polowa ? 1 - przyWezle / miejsce : 1 - (ODCIAZENIE_OD_DOCISKU * przyWezle) / polowa;

  return (Math.max(0, udzial) * sila) / 4;
}
