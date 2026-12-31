/** Web Worker z obliczeniami, które trwają dłużej niż klatka: ile belka uniesie, jak ją poprawić i jak ugnie się z czasem. */
import { dobierzZbrojenie, ugiecieWCzasie, zbudujModel } from '@strzemie/silnik';
import { policzPomylki } from '../pomylka/licz.ts';
import { odpowiadaj, type LiczyDalej } from '../stan/pracownik.ts';
import { policzUniesie } from './licz.ts';
import type { Odpowiedz, UmowaPrac, Zlecenie } from './usePraca.ts';

function policz(z: Zlecenie, liczyDalej: LiczyDalej): Odpowiedz {
  switch (z.rodzaj) {
    case 'uniesie': return { rodzaj: z.rodzaj, wynik: policzUniesie(z.zadanie) };
    case 'dobor': return { rodzaj: z.rodzaj, wynik: dobierzZbrojenie(z.zadanie, liczyDalej) };
    case 'wCzasie': return { rodzaj: z.rodzaj, wynik: ugiecieWCzasie({ model: zbudujModel(z.zadanie) }) };
    case 'pomylki': return { rodzaj: z.rodzaj, wynik: policzPomylki(z.zadanie) };
    default: return z satisfies never;
  }
}

odpowiadaj<UmowaPrac>(policz);
