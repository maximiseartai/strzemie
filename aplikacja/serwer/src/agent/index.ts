import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { streamSSE } from 'hono/streaming';
import { KOMUNIKATY, LIMIT_TRESCI, niepewna, zOdpowiedz, zPolecenie, type StanAgenta, type ZdarzenieOkna, type ZgloszoneOkno } from '@strzemie/narzedzia';
import { z } from 'zod';
import { odczytajTresc, odmowaPoCalejTresci } from '../granica.ts';
import { dowodZnajomosciTokenu, SCIEZKA_DOWODU, zPytanieODowod } from './dowod.ts';
import { tylkoProgramNaTymKomputerze, tylkoWlasnaStrona, tylkoZTokenem } from './drzwi.ts';
import { mcpPoHttp } from './mcp.ts';
import { HOST } from './adres.ts';
import { nowyMost } from './most.ts';
import { wykonawcaWWatku } from './wykonawca-w-watku.ts';
import { nowyToken, odczytajPlik, ostatniPort, sciezkaPlikuAgenta, sciezkaTokenu, usunPliki, zapiszPliki } from './plik.ts';

export interface OpcjeAgenta {
  katalogDanych: string;
  polecenie: readonly string[] | null;
  srodowisko?: Readonly<Record<string, string>>;
  wersja: string;
  strona?: string;
}

export interface Agent {
  dlaStrony: Hono;
  dlaAgenta: Hono;
  dziala(port: number): void;
  zamknij(): void;
}

const PULS = ':\n\n';

export const PULS_CO_MS = 60_000;

const LIMIT_PYTANIA_O_DOWOD = 1024;

const LIMIT_ODPOWIEDZI_OKNA = 8 * LIMIT_TRESCI;

const zNazwa = z.string().max(200);

const zUstawienia = z.strictObject({ wlaczony: z.boolean() });

const zOkno = z.strictObject({ nazwa: zNazwa });

const zZlecenieStdio = z.strictObject({ kto: z.string().min(1).max(80), polecenie: zPolecenie.nullable() });

const zleZapytanie = (c: Context) => c.json({ blad: 'Złe zapytanie.' }, 400);

export function utworzAgenta({ katalogDanych, polecenie, srodowisko = {}, wersja, strona }: OpcjeAgenta): Agent {
  const plik = sciezkaPlikuAgenta(katalogDanych);
  let token = odczytajPlik(plik)?.token ?? null;
  let port: number | null = null;
  let polaczenie: StanAgenta['polaczenie'] = null;
  const adresStrony = (): string => strona ?? `http://localhost:${port}`;
  const adresZTokenem = (): string | null => (port === null ? null : `http://${HOST}:${port}`);
  const most = nowyMost(adresStrony);
  const zapiszZAdresem = (waznyToken: string, adres: string | null): void => zapiszPliki(katalogDanych, { token: waznyToken, adres, wersja, ...(port !== null && { port }), ...(strona !== undefined && { strona }) });
  const zapisz = (): void => (token === null ? usunPliki(katalogDanych) : zapiszZAdresem(token, adresZTokenem()));
  const polaczono = (kto: string, droga: NonNullable<StanAgenta['polaczenie']>['droga']): void => { polaczenie = { kto, droga, kiedy: new Date().toISOString() }; };

  const stan = (): StanAgenta => ({ wlaczony: token !== null, polaczenie, polecenie: polecenie && [...polecenie], srodowisko: { ...srodowisko }, plikTokenu: sciezkaTokenu(katalogDanych), windows: process.platform === 'win32', adres: `${adresZTokenem()}/mcp`, okna: most.ile() });

  const dlaStrony = new Hono().use(odmowaPoCalejTresci, tylkoWlasnaStrona);
  dlaStrony.get('/', (c) => c.json(stan()));
  dlaStrony.post('/', async (c) => {
    const ustawienia = await odczytajTresc(c, zUstawienia);

    if (!ustawienia.ok) return zleZapytanie(c);
    const { wlaczony } = ustawienia.dane;

    if (wlaczony !== (token !== null)) {
      token = wlaczony ? nowyToken() : null;

      if (!wlaczony) most.zamknij();
      zapisz();
    }

    return c.json(stan());
  });
  dlaStrony.post('/token', (c) => {
    if (token !== null) token = nowyToken();
    zapisz();

    return c.json(stan());
  });
  dlaStrony.post('/okna', async (c) => {
    if (token === null) return c.json<ZgloszoneOkno>({ wlaczony: false });
    const okno = await odczytajTresc(c, zOkno);

    return okno.ok ? c.json<ZgloszoneOkno>({ wlaczony: true, ...most.zglos(okno.dane.nazwa) }) : zleZapytanie(c);
  });
  dlaStrony.get('/okna/:klucz/zdarzenia', async (c, dalej) => {
    await dalej();
    c.res.headers.set('Connection', 'close');
  }, (c) => streamSSE(c, async (strumien) => {
    const koniec = Promise.withResolvers<void>();

    const nadaj = (zdarzenie: ZdarzenieOkna) => {
      void strumien.writeSSE({ data: JSON.stringify(zdarzenie) }).then(() => { if (zdarzenie.co !== 'polecenie') koniec.resolve(); });
    };

    const odlacz = most.podlacz(c.req.param('klucz'), nadaj);

    if (!odlacz) return nadaj({ co: 'koniec' });
    const puls = setInterval(() => void strumien.write(PULS), PULS_CO_MS);
    strumien.onAbort(() => {
      odlacz();
      koniec.resolve();
    });
    await koniec.promise;
    clearInterval(puls);
  }));
  dlaStrony.post('/okna/:klucz/odpowiedzi/:nr', bodyLimit({ maxSize: LIMIT_ODPOWIEDZI_OKNA }), async (c) => {
    const odpowiedz = await odczytajTresc(c, zOdpowiedz);

    return c.json({ przyjeto: most.odpowiedz(c.req.param('klucz'), Number(c.req.param('nr')), odpowiedz.ok ? odpowiedz.dane : niepewna(KOMUNIKATY.nieOdpowiada)) });
  });
  dlaStrony.post('/okna/:klucz/uzyte', async (c) => {
    const okno = await odczytajTresc(c, zOkno);

    return okno.ok ? c.json({ jest: most.uzyte(c.req.param('klucz'), okno.dane.nazwa) }) : zleZapytanie(c);
  });
  dlaStrony.onError((_, c) => zleZapytanie(c));

  const wykonawca = wykonawcaWWatku(most);
  const mcp = mcpPoHttp({ wykonawca, wersja, polaczono: (kto) => polaczono(kto, 'HTTP') });
  const zTokenem = tylkoZTokenem(() => token);
  const dlaAgenta = new Hono();

  for (const sciezka of ['/mcp', '/okno', SCIEZKA_DOWODU]) dlaAgenta.use(sciezka, odmowaPoCalejTresci, tylkoProgramNaTymKomputerze(() => token));
  dlaAgenta.post(SCIEZKA_DOWODU, bodyLimit({ maxSize: LIMIT_PYTANIA_O_DOWOD }), async (c) => {
    const pytanie = await odczytajTresc(c, zPytanieODowod);

    if (!pytanie.ok || token === null || port === null) return c.text('Złe zapytanie.', 400);

    return c.json({ dowod: dowodZnajomosciTokenu({ token, port, liczba: pytanie.dane.liczba }) });
  });
  dlaAgenta.use('/mcp', zTokenem, bodyLimit({ maxSize: LIMIT_TRESCI }));
  dlaAgenta.all('/mcp', (c) => mcp(c.req.raw));
  dlaAgenta.use('/okno', zTokenem, bodyLimit({ maxSize: LIMIT_TRESCI + 1024 }));
  dlaAgenta.post('/okno', async (c) => {
    const zlecenie = await odczytajTresc(c, zZlecenieStdio);

    if (!zlecenie.ok) return c.text('Złe zapytanie.', 400);
    const { kto, polecenie: p } = zlecenie.dane;
    polaczono(kto, 'stdio');

    return c.json({ wersja, odpowiedz: p && (await most.wykonaj(p, { kto, przerwij: c.req.raw.signal })) });
  });

  return {
    dlaStrony,
    dlaAgenta,
    dziala: (nowy) => {
      const poprzedni = ostatniPort(katalogDanych);
      port = nowy;

      if (token === null) return;

      if (poprzedni !== null && poprzedni !== nowy) token = nowyToken();
      zapisz();
    },
    zamknij: () => {
      most.zamknij();
      wykonawca.zamknij();

      if (token !== null && odczytajPlik(plik)?.adres === adresZTokenem()) zapiszZAdresem(token, null);
    },
  };
}
