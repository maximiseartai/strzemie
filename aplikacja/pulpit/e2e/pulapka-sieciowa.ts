import { once } from 'node:events';
import { createServer } from 'node:net';

export interface PulapkaSieciowa {
  readonly przelacznik: string;
  ktoProbowal(): readonly string[];
  zamknij(): Promise<void>;
}

const NAZWA_SERWERA = /(?:[a-z\d-]+\.)+[a-z]{2,}/iu;

export async function zastawPulapke(): Promise<PulapkaSieciowa> {
  const proby: string[] = [];

  const serwer = createServer((polaczenie) => {
    polaczenie.on('error', () => polaczenie.destroy());
    polaczenie.once('data', (powitanie) => {
      proby.push(NAZWA_SERWERA.exec(powitanie.toString('latin1'))?.[0] ?? 'nieznany adres');
      polaczenie.destroy();
    });
  });

  serwer.listen(0, '127.0.0.1');
  await once(serwer, 'listening');

  const adres = serwer.address();

  if (!(adres instanceof Object)) {
    throw new Error('Pułapka nie ma portu.');
  }

  return {
    przelacznik: `--host-resolver-rules=MAP * 127.0.0.1:${adres.port}, EXCLUDE 127.0.0.1`,
    ktoProbowal: () => proby,
    async zamknij() {
      serwer.close();
      await once(serwer, 'close');
    },
  };
}
