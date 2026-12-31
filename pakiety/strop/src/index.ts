/** Strop jako teczka elementów, które przekazują sobie siły. Opis: docs/STROP.md. */
export * from './schemat.ts';
export { WERSJA_TECZKI, wczytajDokument, type Dokument } from './dokument.ts';
export { kluczSztuki, punktSztuki, type Polozenie, type Sztuka } from './graf.ts';
export {
  ciezarSlupa, policzSily, poleSlupa, silySztuki, skrajneStyku,
  type Oddana, type Pole, type Sila, type SilaStyku, type Sily, type SilySztuki, type Skladniki, type SkrajneStyku,
} from './sily.ts';
export { NAZWY_ZESTAWOW, zawyzenie, zdanieZawyzenia, zestawySil, type IdZestawu, type Zawyzenie, type ZestawSil } from './slup.ts';
export { materialyStropu, slupZUkladu, stopaZUkladu, ukladSlupa, ukladStopy, zSilamiStropu } from './na-uklad.ts';
export {
  bezPretow, czyZeStyku, zeStropu, doSprawdzenia, naGranicyElementu, projektZSilami, przelicz, sprawdzElement, stanElementu, teSameWejscia, wejscieElementu,
  type PoliczonyStrop, type SkrotWyniku, type Sprawdzone, type StanElementu, type Wejscie, type WynikElementu, type WynikSztuk,
} from './sprawdz.ts';
export { CIEZAR_BEZ_PLYTY } from './odpowiedz.ts';
export { belkaZOdpornoscia, plytaZOdpornoscia } from './odpornosc.ts';
export {
  pozycjeStropu, zbierzObciazenia,
  type Czynnik, type JednostkaObciazenia, type MiejsceObciazenia, type PozycjaStropu, type TabelaObciazen, type WierszObciazenia, type ZebraneObciazenia, type ZPozycji,
} from './zebranie.ts';
export { bilans, dlugoscPlyty, type Bilans } from './bilans.ts';
export { bezPretowPlyty } from './nad-zebrem.ts';

export { polowyPlyty } from './polka.ts';

export { rozniceDrog, zdanieDrog, type RoznicaDrog } from './drogi.ts';
export { DrogaStropu, type SztukaStropu } from './droga-liczb.ts';

export { drogaDoGruntu, type DrogaDoGruntu, type StykDrogi } from './droga.ts';
export {
  dwaWarianty, policzWariant, przesla, rowneOsie, siatkaRzutu, zalozeniaDomyslne, ZWYKLE_ROZPIETOSCI,
  type Hala, type Rzut, type Siatka, type Wariant, type WymiarBelki, type Zalozenia,
} from './rozstawienie.ts';
export { maPierwszeZbrojenie, teczkaZRzutu, ustawGrubosc } from './zbuduj.ts';

export { dobierzStrop, type CoDobrac } from './dobierz.ts';
export { betonStropu, rzutTeczki, zalozeniaTeczki, zPodloga, zRzutem, type BetonStropu, type RzutTeczki } from './rzut.ts';

export { ciezarPodlogi, jednaLiczba, jedyneObciazenie, opisaneWarstwy, warstwyObciazenia, zWarstwami, type ObciazeniePodlogi } from './podloga.ts';
export { stropHali } from './przyklad.ts';

export { najdluzszyZakresStop } from './zakres.ts';
