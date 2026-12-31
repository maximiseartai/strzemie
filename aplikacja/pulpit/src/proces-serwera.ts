/** Osobny proces z serwerem i bazą. Długie liczenie nie zatrzymuje wtedy okna, a awaria serwera go nie zamyka. */
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { otworzMagazyn, type Magazyn } from '../../serwer/src/baza.ts';
import { uruchomSerwer, type Serwer } from '../../serwer/src/serwer.ts';
import type { DoSerwera, OdSerwera, PowodAwarii } from './umowa-serwera.ts';

const okno = process.parentPort;
const wyslij = (w: OdSerwera): void => okno.postMessage(w);
const trescBledu = (e: unknown): string => (e instanceof Error ? e.message : String(e));

let magazyn: Magazyn | null = null;
let serwer: Serwer | null = null;

async function start({ plikBazy, port, token }: Extract<DoSerwera, { typ: 'start' }>): Promise<void> {
  let powod: PowodAwarii = 'baza';
  try {
    mkdirSync(dirname(plikBazy), { recursive: true });
    magazyn = otworzMagazyn(plikBazy);
    powod = 'port';
    serwer = await uruchomSerwer(magazyn, { port, token });
    wyslij({ typ: 'gotowy', port: serwer.port });
  } catch (e) {
    magazyn?.zamknij();
    magazyn = null;
    wyslij({ typ: 'niepowodzenie', powod, tresc: trescBledu(e) });
  }
}

okno.on('message', ({ data }: { data: DoSerwera }) => {
  switch (data.typ) {
    case 'start':
      void start(data);
      return;
    case 'ileNowych':
    case 'przenies':
      try {
        wyslij({ typ: 'wynik', nr: data.nr, ile: magazyn![data.typ](data.sciezka) });
      } catch (e) {
        wyslij({ typ: 'blad', nr: data.nr, tresc: trescBledu(e) });
      }
      return;
    case 'zamknij':
      // Bez czekania na otwarte połączenia, bo okna już nie ma, a zapis w bazie jest natychmiastowy.
      magazyn?.zamknij();
      process.exit(0);
    // eslint-disable-next-line no-fallthrough -- process.exit nie wraca.
    default:
      data satisfies never;
  }
});
