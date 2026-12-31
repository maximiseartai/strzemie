import { limitCzasu } from '../../pakiety/silnik/testy/szybkosc.ts';
import { pilnujCzasuPliku, pilnujCzasuProcesora } from './czas-procesora.ts';
import { NAJDLUZSZY_PLIK_NA_GITHUBIE_MS, NAJDLUZSZY_TEST_MS } from './ustawienia.ts';

let granicaTegoKomputeraMs: number | undefined;

if (process.env['GITHUB_ACTIONS'] === 'true') {
  pilnujCzasuPliku(NAJDLUZSZY_PLIK_NA_GITHUBIE_MS);
}

pilnujCzasuProcesora(() => {
  granicaTegoKomputeraMs ??= limitCzasu(NAJDLUZSZY_TEST_MS);

  return granicaTegoKomputeraMs;
});
