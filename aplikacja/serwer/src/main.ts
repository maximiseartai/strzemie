/** Serwer dla `npm start`: baza w katalogu programu i strona z tego samego adresu. */
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { otworzMagazyn } from './baza.ts';
import { uruchomSerwer } from './serwer.ts';
import { WERSJA_PROGRAMU } from './wersja.ts';

const KATALOG = resolve(import.meta.dirname, '../../..');
const plikBazy = resolve(process.env.STRZEMIE_BAZA ?? resolve(KATALOG, 'dane-uzytkownika/strzemie.db'));
const strona = resolve(KATALOG, 'aplikacja/web/dist');

mkdirSync(dirname(plikBazy), { recursive: true });
const magazyn = otworzMagazyn(plikBazy);

const katalogDanych = dirname(plikBazy);

const serwer = await uruchomSerwer(magazyn, {
  port: Number(process.env.STRZEMIE_PORT ?? 4310), ...(existsSync(strona) ? { strona } : {}),
  agent: { katalogDanych, polecenie: [process.execPath, resolve(KATALOG, 'aplikacja/serwer/dist/agent.mjs'), katalogDanych], wersja: WERSJA_PROGRAMU },
});

process.stdout.write(`Strzemię działa na http://localhost:${serwer.port}\n`);

for (const sygnal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(sygnal, async () => {
    await serwer.zamknij();
    magazyn.zamknij();
    process.exit(0);
  });
}
