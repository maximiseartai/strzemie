/** Zadane pytanie. Zostaje po przejściu do belki i z powrotem, a znika po otwarciu innej belki. */
import { create } from 'zustand';
import { useProjekt } from '../stan/projekt.ts';
import { POCZATEK, type StanPytania } from './pytanie.ts';

export const useUniesie = create<StanPytania>(() => POCZATEK);

useProjekt.subscribe((teraz, przed) => {
  if (teraz.sesja !== przed.sesja) useUniesie.setState(POCZATEK);
});
