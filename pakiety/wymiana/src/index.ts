export type { Wczytane } from './wynik.ts';
export { silyUkladu, sprawdzSily, WIELKOSCI_SIL, type WielkoscSily, type WierszSil, type Zgodnosc } from './sily.ts';
export { zapiszSaf, type ZapisSaf } from './saf/zapis.ts';
export { wczytajSaf, type UkladZPliku } from './saf/odczyt.ts';
export { wczytajRobot } from './robot/odczyt.ts';
export { zapiszRobot, type ZapisRobota } from './robot/zapis.ts';
export { polaczMcp, type KlientMcp, type Lacze, type Narzedzie } from './soldis/mcp.ts';
export { NARZEDZIA_SOLDISA, policzWSoldisie, wykonajSkrypt, type Dialekt } from './soldis/soldis.ts';
export { dodajBelke } from './belka.ts';
