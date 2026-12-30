/** Skąd różnica między wynikiem Strzemienia a wynikiem z innego programu albo z kartki. */
export type * from './typy.ts';
export { przygotujRachunek, type Krzywa, type Rachunek } from './rachunek.ts';
export { nazwaWariantu, POWODY, zalozeniaPowodow, zrodlaRoznicy, type OpisPowodu, type Rodzina, type Wariant } from './powody.ts';
export { rozpoznaj, type Dopasowanie, type Podpowiedz, type Rozpoznanie, type Wniosek } from './rozpoznaj.ts';
export { sprawdzSily, type WynikSil } from './sprawdz-sily.ts';
