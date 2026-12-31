import { policzBezOstrzezen, type Uklad } from '@strzemie/uklady';
import type { Drgania } from './drgania.ts';
import { metodaSil, rownania, type MetodaSil, type Rownania } from './metodaSil.ts';
import { ukladyPodstawowe } from './wiezi.ts';

export interface JedynkaZMetodySil {
  metoda: MetodaSil;
  rownania: Rownania;
}

const PRZYPADEK = 'P';

export function jedynkaZMetodySil({ uklad, stopnie }: Pick<Drgania, 'uklad' | 'stopnie'>, nr: number): JedynkaZMetodySil | null {
  const { wezel, kierunek } = stopnie[nr]!;
  const podJedynka: Uklad = { ...uklad, przypadki: [{ id: PRZYPADEK, nazwa: 'Siła 1', dzialanie: 'G' }], obciazenia: [{ id: 'jedynka', przypadek: PRZYPADEK, rodzaj: 'silaWezla', wezel, P: 1, ...(kierunek === 'x' && { pochylenie: 90 }) }] };
  const wprost = policzBezOstrzezen(podJedynka);
  const zdjete = wprost.ok ? ukladyPodstawowe(wprost, 1)[0] : undefined;
  const metoda = zdjete ? metodaSil(podJedynka, zdjete) : null;

  return metoda && { metoda, rownania: rownania(metoda, ['sily']) };
}
