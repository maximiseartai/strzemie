import type { Sprawdzenie } from './wyniki.ts';

export const stosunek = (skutek: number, nosnosc: number): number => (skutek <= 0 ? 0 : skutek / nosnosc);

const SPELNIONE_DO = 0.9;

export const statusWytezenia = (wytezenie: number): Sprawdzenie['status'] => (wytezenie <= SPELNIONE_DO ? 'spelnione' : wytezenie <= 1 ? 'blisko' : 'przekroczone');

type Dane = Omit<Sprawdzenie, 'wytezenie' | 'status' | 'opis' | 'rosnieZObciazeniem'> & {
  rosnieZObciazeniem?: false;
  opis: { dobrze: string; zle: string };
  wytezenie?: number;
};

export function sprawdzenie({ opis, ...dane }: Dane): Sprawdzenie {
  const { wartosc, granica, warunek } = dane;
  const wytezenie = dane.wytezenie ?? (warunek === 'max' ? stosunek(wartosc, granica) : stosunek(granica, wartosc));
  const status = statusWytezenia(wytezenie);

  return { ...dane, rosnieZObciazeniem: dane.rosnieZObciazeniem ?? true, wytezenie, status, opis: status === 'przekroczone' ? opis.zle : opis.dobrze };
}

export function zeroJedynkowe(dane: Dane): Sprawdzenie {
  const wynik = sprawdzenie(dane);

  return wynik.status === 'blisko' ? { ...wynik, status: 'spelnione' } : wynik;
}

export const nieDotyczy = (dane: Pick<Sprawdzenie, 'id' | 'nazwa' | 'grupa' | 'punkt' | 'warunek' | 'jednostka' | 'opis'>): Sprawdzenie =>
  ({ ...dane, rosnieZObciazeniem: true, wartosc: 0, granica: 0, wytezenie: 0, x: null, status: 'nieDotyczy' });
