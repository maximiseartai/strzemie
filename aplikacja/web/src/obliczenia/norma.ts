/** Podstawa obliczeń, podawana wszędzie tymi samymi słowami. Daty: research/16a-potrzeby-polska.md, wniosek 1. */
import { NORMA_MATERIALU, NORMY, type RodzajMaterialu } from '@strzemie/silnik';

export const NORMA = `${NORMY['EC2-1-1:2008'].znak} z załącznikiem krajowym PL`;

export const NORMA_POZARU = NORMY['EC2-1-2:2008'].znak;

export const STATUS_NORMY = NORMY['EC2-1-1:2008'].status;

function wedlugCzego(m: RodzajMaterialu): string {
  const norma = NORMY[NORMA_MATERIALU[m]];
  const zalacznik = `${norma.znak} z załącznikiem PL`;

  return 'status' in norma ? `${zalacznik}, ${norma.status}` : zalacznik;
}

export const stopkaKartki = (materialy: readonly [RodzajMaterialu, ...RodzajMaterialu[]]): string => [...new Set(materialy)].map(wedlugCzego).join('; ');
