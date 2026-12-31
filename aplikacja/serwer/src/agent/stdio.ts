import { Console } from 'node:console';

import { HOST } from './adres.ts';
import { mcpPoStdio } from './mcp.ts';
import { oknoProgramu } from './okno-programu.ts';
import { odczytajPlik, sciezkaPlikuAgenta } from './plik.ts';
import { wykonawcaNaMiejscu } from './wykonawca.ts';
import { doDziennika } from '../dziennik.ts';
import { WERSJA_PROGRAMU } from '../wersja.ts';

globalThis.console = new Console(process.stderr);

for (const zmienna of ['NO_PROXY', 'no_proxy']) process.env[zmienna] = HOST;

const [katalogDanych] = process.argv.slice(2);

if (katalogDanych === undefined) {
  doDziennika('Podaj katalog danych Strzemienia. Całe polecenie jest na stronie Agent w programie.');
  process.exit(2);
}

const okno = oknoProgramu({ plik: () => odczytajPlik(sciezkaPlikuAgenta(katalogDanych)), wyslij: fetch }, WERSJA_PROGRAMU);

mcpPoStdio({ wykonawca: wykonawcaNaMiejscu(okno), wersja: WERSJA_PROGRAMU, polaczono: (kto) => void okno.przedstaw(kto).catch(() => undefined) });
