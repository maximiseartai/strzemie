/** Te same typy oddaje odczyt pliku `.str` i tabeli ze schowka w silniku. */
export type { Wczytane, WierszSil } from '@strzemie/silnik';
export { silyUkladu, sprawdzSily, WIELKOSCI_SIL, type WielkoscSily, type Zgodnosc } from './sily.ts';
export { zapiszSaf, type ZapisSaf } from './saf/zapis.ts';
export { wczytajSaf, type UkladZPliku } from './saf/odczyt.ts';
export { wczytajRobot } from './robot/odczyt.ts';
export { zapiszRobot, type ZapisRobota } from './robot/zapis.ts';
export { polaczMcp, type KlientMcp, type Lacze, type Narzedzie } from './soldis/mcp.ts';
export { NARZEDZIA_SOLDISA, policzWSoldisie, wykonajSkrypt, type Dialekt } from './soldis/soldis.ts';
export { dodajBelke } from './belka.ts';

export { wczytajStr, zapiszStr, type DoDopisania, type ZapisStr } from './robot/str.ts';

export type { JezykRobota } from './robot/slowa.ts';

export { zapiszXlsx, type Arkusz, type Komorka } from './xlsx.ts';

export { liczbyDoPorownania, type LiczbyDoPorownania } from './porownanie.ts';

export type { Blok, DokumentWorda, Komorka as KomorkaWorda, Napis, Rysunek as RysunekWorda, Wtret } from './docx/model.ts';

export { kawalki, podzielNaWiersze, samZnak, zWartosci, type KawalekWzoru, type Wezel } from './docx/wzory.ts';

export { SZEROKOSC_TRESCI_MM, szerokosciKolumn, zapiszDocx } from './docx/zapis.ts';

export { rozpakuj, rozpakujBajty, spakuj, type Bajty } from './zip.ts';

export { zGestoscia } from './png.ts';

export { zapiszSafZRazem } from './saf/razem.ts';
