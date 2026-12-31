import { limitCzasu } from '../../pakiety/silnik/testy/szybkosc.ts';
import { pilnujCzasuProcesora } from './czas-procesora.ts';
import { NAJDLUZSZY_TEST_MS } from './ustawienia.ts';

let granicaTegoKomputeraMs: number | undefined;

pilnujCzasuProcesora(() => {
  granicaTegoKomputeraMs ??= limitCzasu(NAJDLUZSZY_TEST_MS);

  return granicaTegoKomputeraMs;
});
