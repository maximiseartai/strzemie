import { betonKlasy, stalGatunku, type GatunekStali, type KlasaBetonu, type Parametry } from '@strzemie/silnik';
import { zapis, zJednostka } from '../format.ts';
import type { WierszListy } from './kartka.ts';

export const MODELE_MATERIALOW = ['Wykresy materiałów', 'beton paraboliczno-prostokątny, 3.1.7(1), a w dobieraniu prętów prostokątny, 3.1.7(3). Stal bez wzmocnienia, 3.2.7(2)'] as const satisfies WierszListy;

export function opisBetonu(klasa: KlasaBetonu, p: Pick<Parametry, 'alfaCC' | 'alfaCT' | 'gammaC'>): string {
  const { fck, fctm, fctk005, Ecm } = betonKlasy(klasa);

  return `${klasa}, f_ck = ${zJednostka(fck, 'sigmaBetonu')}, do obliczeń f_cd = ${zapis((p.alfaCC * fck) / p.gammaC, 2)}\u202fMPa. Na rozciąganie f_ctm = ${zJednostka(fctm, 'sigmaBetonu')}, do obliczeń f_ctd = ${zapis((p.alfaCT * fctk005) / p.gammaC, 2)}\u202fMPa. E_cm = ${zapis(Ecm / 1000, 1)}\u202fGPa`;
}

export function opisStali(gatunek: GatunekStali, { gammaS }: Pick<Parametry, 'gammaS'>): string {
  const { fyk, Es } = stalGatunku(gatunek);

  return `${gatunek}, f_yk = ${zJednostka(fyk, 'sigmaStali')}, do obliczeń f_yd = ${zapis(fyk / gammaS, 1)}\u202fMPa. E_s = ${zapis(Es / 1000, 0)}\u202fGPa`;
}
