/** Belka i jej cena słowami. */
import { KLASY_BETONU } from '@strzemie/silnik';
import type { WariantBelki } from '@strzemie/uproszczony';
import { zapis } from '../format.ts';
import type { Kryterium } from './stan.ts';

export const klasa = (fck: number): string => KLASY_BETONU.find((k) => k.startsWith(`C${fck}/`))!;
export const wymiary = ({ b, h }: { b: number; h: number }): string => `${b}\u00a0×\u00a0${h}\u202fmm`;
export const zbrojenie = ({ belka: { nDol, fiDol, nGora, fiGora, fiStrz, ramiona, rozstaw } }: WariantBelki): string =>
  `dołem ${nDol}⌀${fiDol}, górą ${nGora}⌀${fiGora}, strzemiona ${ramiona === 2 ? '' : `${ramiona}-ramienne `}⌀${fiStrz} co ${rozstaw}\u202fmm`;

const JEDNOSTKA: Record<Kryterium, string> = { koszt: 'zł', stal: 'kg', wysokosc: 'zł' };
/** Wielkość z osi pionowej: koszt albo masa stali. */
export const wartosc = (y: number, kryterium: Kryterium): string => `${zapis(y, 0)}\u202f${JEDNOSTKA[kryterium]}`;
