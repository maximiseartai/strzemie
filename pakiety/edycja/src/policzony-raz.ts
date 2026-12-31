import { policzBezOstrzezen, type Uklad, type WynikUkladu } from '@strzemie/uklady';

const policzone = new WeakMap<Uklad, WynikUkladu>();

export function policzonyRaz(u: Uklad): WynikUkladu {
  const jest = policzone.get(u);

  if (jest) return jest;
  const wynik = policzBezOstrzezen(u);
  policzone.set(u, wynik);

  return wynik;
}
