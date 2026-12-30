/** Strop jako teczka elementów, które przekazują sobie siły. Opis: docs/STROP.md. */
export * from './schemat.ts';
export { kluczSztuki, punktSztuki, type Polozenie, type Sztuka } from './graf.ts';
export {
  ciezarSlupa, ciezarStopy, policzSily, poleSlupa, silySztuki, skrajneStyku,
  type Oddana, type Pole, type Sila, type SilaStyku, type Sily, type SilySztuki, type Skladniki, type SkrajneStyku,
} from './sily.ts';
export { NAZWY_ZESTAWOW, zawyzenie, zdanieZawyzenia, zestawySil, type IdZestawu, type Zawyzenie, type ZestawSil } from './slup.ts';
export {
  czyZeStyku, doSprawdzenia, projektZSilami, przelicz, sprawdzElement, stanElementu,
  type PoliczonyStrop, type Sprawdzone, type StanElementu, type WynikElementu, type WynikSztuk,
} from './sprawdz.ts';
export { bilans, dlugoscPlyty, type Bilans } from './bilans.ts';
export { drogaDoGruntu, type DrogaDoGruntu, type StykDrogi } from './droga.ts';
export {
  dwaWarianty, policzWariant, przesla, rowneOsie, siatkaRzutu, zalozeniaDomyslne, ZWYKLE_ROZPIETOSCI,
  type Hala, type Rzut, type Siatka, type Wariant, type WymiarBelki, type Zalozenia,
} from './rozstawienie.ts';
export { teczkaZRzutu, zazbroj } from './zbuduj.ts';
