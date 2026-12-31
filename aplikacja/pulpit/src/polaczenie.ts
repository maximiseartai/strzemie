/**
 * Polecenie, które działa w trybie Node zainstalowanej aplikacji i wypisuje na wyjście adres i token otwartego Strzemienia.
 * Tą samą drogą uruchamia się serwer MCP po stdio, opis w docs/PULPIT.md.
 */
import { katalogDanych } from './dane.ts';
import { odczytajPolaczenie } from './plik-polaczenia.ts';

const polaczenie = odczytajPolaczenie(katalogDanych());
if (polaczenie) process.stdout.write(`${JSON.stringify({ adres: polaczenie.adres, token: polaczenie.token })}\n`);
else {
  process.stderr.write('Strzemię nie jest otwarte.\n');
  process.exitCode = 1;
}
