/** Web Worker z obliczeniami, które trwają dłużej niż klatka: ile belka uniesie i jak ją poprawić. */
import { dobierzZbrojenie } from '@strzemie/silnik';
import { policzUniesie } from './licz.ts';
import type { Odpowiedz, Zlecenie } from './usePraca.ts';

onmessage = ({ data }: MessageEvent<Zlecenie>) => {
  const odpowiedz: Odpowiedz = data.rodzaj === 'uniesie' ? { rodzaj: 'uniesie', wynik: policzUniesie(data.zadanie) } : { rodzaj: 'dobor', wynik: dobierzZbrojenie(data.zadanie) };
  postMessage(odpowiedz);
};
