/** Web Worker z obliczeniami, które trwają dłużej niż klatka: ile belka uniesie, jak ją poprawić i jak ugnie się z czasem. */
import { dobierzZbrojenie, ugiecieWCzasie, zbudujModel } from '@strzemie/silnik';
import { policzPomylki } from '../pomylka/licz.ts';
import { policzUniesie } from './licz.ts';
import type { Odpowiedz, Zlecenie } from './usePraca.ts';
import { zNaszegoWatku } from '../stan/watek.ts';

function policz(z: Zlecenie): Odpowiedz {
  switch (z.rodzaj) {
    case 'uniesie': return { rodzaj: z.rodzaj, wynik: policzUniesie(z.zadanie) };
    case 'dobor': return { rodzaj: z.rodzaj, wynik: dobierzZbrojenie(z.zadanie) };
    case 'wCzasie': return { rodzaj: z.rodzaj, wynik: ugiecieWCzasie({ model: zbudujModel(z.zadanie) }) };
    case 'pomylki': return { rodzaj: z.rodzaj, wynik: policzPomylki(z.zadanie) };
    default: return z satisfies never;
  }
}

onmessage = zNaszegoWatku<Zlecenie>((zlecenie) => postMessage(policz(zlecenie)));
