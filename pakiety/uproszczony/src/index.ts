/**
 * Zamrożone algorytmy uproszczone jako zwykłe funkcje. Pakiet nie importuje silnika, żeby porównanie było uczciwe.
 * `obliczA`, `obliczB` i `obliczC` liczą zawsze. `szacuj` mówi też, czy za taki wynik można odpowiadać.
 */
import { obliczA, obliczB, obliczC } from './algorytmy.ts';
import { naA, type Wariant, type Wejscie, type Wyjscie } from './typy.ts';
import { pozaZakresem, type Przekroczenie } from './zakres.ts';

export { betonO, policzSzybko, type Belka, type Beton, type Wynik } from './szybki.ts';
export { pozaZakresemSzybkiego, ZAKRES_SZYBKIEGO, type CechaSzybkiego, type PowodSzybkiego, type UkladSzybkiego } from './zakres-szybkiego.ts';
export {
  ILE, podziel, polacz, POWODY, przeszukaj, skutki, type Ceny, type Porcja, type Powod, type Wariant as WariantBelki, type WynikSzukania, type Zadanie,
} from './szukaj.ts';
export { K, obliczA, obliczB, obliczC, ZAMROZENIE } from './algorytmy.ts';
export { naA, WEJSCIA, WIELKOSCI, type Wariant, type Wejscie, type WejscieA, type Wielkosc, type Wyjscie, type WyjscieA } from './typy.ts';
export { pozaZakresem, ZAKRES, type Cecha, type Przekroczenie } from './zakres.ts';

export const ALGORYTMY: Record<Wariant, (b: Wejscie) => Wyjscie> = {
  A: (b) => {
    const { y1, y2, y3, y4, y5 } = obliczA(naA(b));
    return { m_rd_knm: y1, v_rd_kn: y2, t_rd_knm: y3, w_k_mm: y4, f_mm: y5 };
  },
  B: obliczB,
  C: obliczC,
};

export type Szacunek =
  | { odpowiada: true; wyniki: Wyjscie }
  /** Belka jest poza zakresem. Liczby są, ale nikt nie zmierzył ich błędu. */
  | { odpowiada: false; wyniki: Wyjscie; powody: Przekroczenie[] };

export function szacuj(b: Wejscie, wariant: Wariant = 'A'): Szacunek {
  const powody = pozaZakresem(b);
  const wyniki = ALGORYTMY[wariant](b);
  return powody.length === 0 ? { odpowiada: true, wyniki } : { odpowiada: false, wyniki, powody };
}
