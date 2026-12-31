import { HOST } from './adres.ts';
import { mcpPoStdio } from './mcp.ts';
import { oknoProgramu } from './okno-programu.ts';
import { odczytajPlik, sciezkaPlikuAgenta } from './plik.ts';
import { wykonawcaNaMiejscu } from './wykonawca.ts';
import { WERSJA_PROGRAMU } from '../wersja.ts';

console.log = console.error;

for (const zmienna of ['NO_PROXY', 'no_proxy']) process.env[zmienna] = HOST;

const [katalogDanych] = process.argv.slice(2);

if (katalogDanych === undefined) {
  console.error('Podaj katalog danych Strzemienia. Całe polecenie jest na stronie Agent w programie.');
  process.exit(2);
}

const okno = oknoProgramu({ plik: () => odczytajPlik(sciezkaPlikuAgenta(katalogDanych)), wyslij: fetch }, WERSJA_PROGRAMU);

mcpPoStdio({ wykonawca: wykonawcaNaMiejscu(okno), wersja: WERSJA_PROGRAMU, polaczono: (kto) => void okno.przedstaw(kto).catch(() => undefined) });
