/** To, co ktoś wpisał albo narzucił. Puste pole bierze wartość z bieżącej belki, więc po jej zmianie pytanie zaczyna się od niej. */
import { create } from 'zustand';
import type { IdOddzialywania } from '@strzemie/silnik';
import type { Ceny } from '@strzemie/uproszczony';
import { BEZ_OGRANICZEN, CENY_PRZYKLADOWE, type Kryterium, type Ograniczenia, type Wskazany } from '@strzemie/edycja/znajdz/wybor';
import { useProjekt } from '../stan/projekt.ts';

export { BEZ_OGRANICZEN, CENY_PRZYKLADOWE, type Kryterium, type Ograniczenia, type Wskazany };



interface Wpisane {
  L: number | null;
  g: number | null;
  q: number | null;
  kategoria: IdOddzialywania | null;
  otulina: number | null;
}
const Z_BELKI: Wpisane = { L: null, g: null, q: null, kategoria: null, otulina: null };



interface StanSzukania extends Wpisane {
  ograniczenia: Ograniczenia;
  kryterium: Kryterium;
  ceny: Ceny;
  wskazany: Wskazany | null;
}

export const useZnajdz = create<StanSzukania>(() => ({ ...Z_BELKI, ograniczenia: BEZ_OGRANICZEN, kryterium: 'koszt', ceny: CENY_PRZYKLADOWE, wskazany: null }));

export const ogranicz = (o: Partial<Ograniczenia>): void => useZnajdz.setState((s) => ({ ograniczenia: { ...s.ograniczenia, ...o } }));

useProjekt.subscribe((teraz, przed) => {
  if (teraz.projekt !== przed.projekt) useZnajdz.setState({ ...Z_BELKI, wskazany: null });
});
