/** Część, która wymaga Node: wątki, osobne procesy i pomiar czasu. */
export { generujZestaw, WERSJA_SILNIKA, type OpcjeZestawu } from './generuj.ts';
export { kluczPrzekroju, type Czesc } from './losowanie.ts';
export { LIMITY, sprawdzKod, type WynikKontroli, type Zlozonosc } from './kontrola.ts';
export { wykonaj, type WynikWykonania } from './wykonaj.ts';
export { metodaZKodu, metodaZPliku, metodyBazowe, metodyWzorcowe, type WynikPrzygotowania } from './metody.ts';
export { ocen, type MetodaDoOceny, type Szacunki } from './ocena.ts';
