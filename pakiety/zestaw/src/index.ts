/** Część bez zależności od Node, więc używa jej też interfejs. Generowanie, uruchamianie kodu i ocena są w `@strzemie/zestaw/node`. */
export * from './rekord.ts';
export * from './umowa.ts';
export { projektNaDane, rekordBelki, rekordNaProjekt, UPROSZCZENIA_ZESTAWU } from './belka.ts';
export { drugaOpinia, projektNaBelke, type DrugaOpinia } from './druga-opinia.ts';
export { kosztBelki, potwierdz, wariantNaProjekt, type Potwierdzenie } from './potwierdz.ts';
export { csvNaRekordy, FORMATY, jsonNaMeta, jsonNaZestaw, KOLUMNY, type Format } from './formaty.ts';
export { SMUKLOSC, UDZIAL_M_QP, ZAKRESY, type Zakres } from './losowanie.ts';
export { LINIE_BAZOWE, type LiniaBazowa } from './bazowe.ts';
export { policzMiary, wspolczynnikK, zMiary, type Miary } from './miary.ts';
export {
  spelniaProg, WERSJE, zOcena, zProgi, type Czas, type Metoda, type Ocena, type Progi, type Wersja, type WierszOceny,
} from './ocena.ts';
