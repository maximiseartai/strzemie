import { POZAR_PO_WLACZENIU, type Plyta, type Projekt } from '@strzemie/silnik';
import type { Teczka } from './schemat.ts';

type ZUstawieniami = Pick<Teczka, 'ustawienia'>;

export const plytaZOdpornoscia = ({ ustawienia: { odpornosc } }: ZUstawieniami, plyta: Plyta): Plyta => (odpornosc === undefined ? plyta : { ...plyta, odpornosc });

export function belkaZOdpornoscia({ ustawienia: { odpornosc } }: ZUstawieniami, projekt: Projekt): Projekt {
  const wlasna = projekt.pozar?.wymagana ?? null;
  return odpornosc === undefined || wlasna !== null ? projekt : { ...projekt, pozar: { ...POZAR_PO_WLACZENIU, ...projekt.pozar, wymagana: odpornosc } };
}

export const bezOdpornosci = (t: Teczka): Teczka => {
  const { odpornosc: _, ...ustawienia } = t.ustawienia;
  return { ...t, ustawienia };
};
