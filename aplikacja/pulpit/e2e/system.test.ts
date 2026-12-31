/** Styk programu z systemem: menu, okna zapisu, linki, dawna baza, awarie i to, czego stronie nie wolno. */
import { execFile } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { createServer, type AddressInfo } from 'node:net';
import { join } from 'node:path';
import { setTimeout as odczekaj } from 'node:timers/promises';
import { promisify } from 'node:util';
import { otworzMagazyn } from '../../serwer/src/baza.ts';
import { expect, nazwaBelki, otworzObciazenia, projekt, test, wpiszSile, zacznijOdBelki, zMenu } from './aplikacja.ts';
import { katalogProgramu, plikAsar, plikProgramu } from './paczka.ts';
import { zastawPulapke } from './pulapka-sieciowa.ts';
import { BEZ_AWARII, uruchomDoKonca } from './uruchom.ts';

test('menu jest po polsku i robi to samo co strona', async ({ odSrodka }) => {
  const { app, okno } = await odSrodka();
  const napisy = await app.evaluate(({ Menu }) => {
    const zbierz = (m: Electron.Menu): string[] => m.items.flatMap((p) => (p.type === 'separator' ? [] : [p.label, ...(p.submenu ? zbierz(p.submenu) : [])]));
    return zbierz(Menu.getApplicationMenu()!);
  });
  expect(napisy).not.toContain('');
  expect(napisy.filter((n) => /\b(?:File|Edit|View|Window|Help|Copy|Paste|Cut|Quit|Close|Undo|Redo|Zoom|About|Hide)\b/.test(n))).toEqual([]);

  await zacznijOdBelki(okno);
  await wpiszSile(okno, '35');
  await okno.getByRole('heading', { level: 1 }).click();
  await zMenu(app, 'cofnij');
  await expect(await otworzObciazenia(okno)).toHaveValue(/^30/);
  await zMenu(app, 'ponow');
  await expect(await otworzObciazenia(okno)).toHaveValue(/^35/);
  await zMenu(app, 'projekty');
  await expect(okno.getByRole('dialog').getByRole('heading', { name: 'Projekty' })).toBeVisible();
});

test('PDF ma prawdziwe kartki A4, a zapis do pliku pyta o miejsce', async ({ odSrodka, miejsce }) => {
  const { app, okno } = await odSrodka();
  await zacznijOdBelki(okno);
  const pdf = join(miejsce.dom, 'notka.pdf');
  await app.evaluate(({ dialog, session }, filePath) => {
    dialog.showSaveDialog = (async () => ({ canceled: false, filePath }));
    session.defaultSession.on('will-download', (_e, plik) => {
      Object.assign(globalThis, { zapis: plik.getSaveDialogOptions() });
      plik.setSavePath(filePath.replace('notka.pdf', 'belka.json'));
    });
  }, pdf);

  await zMenu(app, 'zapiszPdf');
  await expect(okno.getByRole('region', { name: 'Podgląd notki' })).toBeVisible();
  await zMenu(app, 'zapiszPdf');
  await expect.poll(() => readFile(pdf, 'latin1').catch(() => '')).toContain('%%EOF');
  const kartki = [...(await readFile(pdf, 'latin1')).matchAll(/\/MediaBox\s*\[([^\]]+)\]/g)].map((m) => m[1]!.trim().split(/\s+/).map((v) => Math.round(Number(v))));
  expect(kartki).toEqual([[0, 0, 595, 842]]);

  await okno.getByRole('button', { name: 'Zamknij notkę' }).click();
  await zMenu(app, 'zapiszDoPliku');
  await expect.poll(() => readFile(join(miejsce.dom, 'belka.json'), 'utf8').catch(() => '')).toContain('Belka stropowa');
  expect(await app.evaluate(() => (globalThis as unknown as { zapis: unknown }).zapis)).toMatchObject({ defaultPath: expect.stringMatching(/Belka stropowa\.json$/), filters: [{ name: 'Projekt Strzemienia', extensions: ['json'] }] });
});

test('link kopiuje się i otwiera w programie', async ({ odSrodka }) => {
  const { app, okno } = await odSrodka();
  await zacznijOdBelki(okno);
  await wpiszSile(okno, '37');
  // Schowek jest wspólny z całym komputerem, więc test sprawdza zgodę, a sam zapis przejmuje.
  expect(await okno.evaluate(async () => {
    navigator.clipboard.write = async ([co]) => { Object.assign(globalThis, { skopiowane: await (await co!.getType('text/plain')).text() }); };
    return (await navigator.permissions.query({ name: 'clipboard-write' as PermissionName })).state;
  })).toBe('granted');
  await zMenu(app, 'skopiujLink');
  await expect(okno.getByText('Otworzy się na komputerze, na którym jest zainstalowane Strzemię.')).toBeVisible();
  const link = await okno.evaluate(() => (globalThis as unknown as { skopiowane: string }).skopiowane);
  expect(link).toMatch(/^strzemie:\/\/app\/#belka=[\w-]+$/);

  await zMenu(app, 'nowaBelka');
  await expect(nazwaBelki(okno)).toHaveText('Belka stropowa 2');
  await app.evaluate(({ app: a }, url) => a.emit('second-instance', {}, ['Strzemie', url], '/'), link);
  await expect(okno.getByRole('button', { name: 'Zapisz u siebie' })).toBeVisible();
  await expect(await otworzObciazenia(okno)).toHaveValue(/^37/);
});

test('projekty z npm start przechodzą po jednym pytaniu, a tamta baza zostaje', async ({ otworz, miejsce }) => {
  const katalog = join(miejsce.dom, 'strzemie/dane-uzytkownika');
  await mkdir(katalog, { recursive: true });
  const dawna = otworzMagazyn(join(katalog, 'strzemie.db'));
  for (const n of ['Belka z zajęć', 'Podciąg']) dawna.dodaj(projekt(n));

  const { okno, pytania, zamknij } = await otworz([], 'Skopiuj');
  await expect(okno.getByRole('dialog').getByRole('listitem')).toHaveText([/Podciąg/, /Belka z zajęć/]);
  expect(pytania()).toEqual(['Na tym komputerze masz 2 projekty z wersji uruchamianej przez npm start. Skopiować je tutaj?']);
  expect(dawna.lista()).toHaveLength(2);
  dawna.zamknij();
  await zamknij();
});

test('uszkodzona baza to jedno zdanie, a plik zostaje obok', async ({ otworz, miejsce }) => {
  const ZDANIE = 'Plik z Twoimi projektami jest uszkodzony i nie da się go odczytać.';
  const uszkodzone = async () => (await readdir(miejsce.dane)).filter((p) => p.startsWith('strzemie-uszkodzona-'));
  await mkdir(miejsce.dane);
  await writeFile(join(miejsce.dane, 'strzemie.db'), 'to nie jest baza danych '.repeat(20));

  // Kto zrezygnuje, zamyka program i niczego nie traci.
  const { kod, wyjscie } = await uruchomDoKonca(plikProgramu(katalogProgramu()), miejsce.env);
  expect(wyjscie).toContain(ZDANIE);
  expect(kod).toBe(BEZ_AWARII);
  expect(await uszkodzone()).toEqual([]);

  const { okno, pytania, zamknij } = await otworz([], 'Zacznij od pustej listy');
  await zacznijOdBelki(okno);
  await wpiszSile(okno, '32');
  await expect(okno.getByText('Zapisano', { exact: true })).toBeAttached();
  expect(pytania()).toEqual([ZDANIE]);
  expect(await uszkodzone()).toHaveLength(1);
  await zamknij();
});

test('zmienna NODE_OPTIONS nie dokłada kodu ani do okna, ani do polecenia agenta', async ({ otworz, miejsce }) => {
  const slady = join(miejsce.dom, 'slady');
  const obcy = join(miejsce.dom, 'obcy.cjs');
  await mkdir(slady);
  await writeFile(obcy, `require('node:fs').writeFileSync(${JSON.stringify(join(slady, 'wszedl'))}, '')`);
  miejsce.env['NODE_OPTIONS'] = `--require=${obcy.replaceAll('\\', '/')}`;

  const { kod, wyjscie } = await uruchomDoKonca(plikProgramu(katalogProgramu()), { ...miejsce.env, ELECTRON_RUN_AS_NODE: '1' }, ['--eval', 'console.error(6 * 7)']);
  expect(wyjscie.trim()).toBe('42');
  expect(kod).toBe(BEZ_AWARII);

  const { okno, zamknij } = await otworz();
  await zacznijOdBelki(okno);
  await zamknij();
  expect(await readdir(slady)).toEqual([]);
});

test('--inspect nie otwiera programu na debuger', async ({ otworz }) => {
  const { okno, wyjscie, zamknij } = await otworz(['--inspect=0']);
  await zacznijOdBelki(okno);
  await zamknij();
  expect(wyjscie()).not.toContain('Debugger listening');
});

test('zajęty port to jedno zdanie i koniec programu', async ({ miejsce }) => {
  const zajety = createServer().listen(0, '127.0.0.1');
  await once(zajety, 'listening');
  const { kod, wyjscie } = await uruchomDoKonca(plikProgramu(katalogProgramu()), { ...miejsce.env, STRZEMIE_PORT: String((zajety.address() as AddressInfo).port) });
  expect(wyjscie).toContain('Strzemię nie wystartowało, bo ten komputer nie pozwala mu otworzyć portu do zapisu projektów.');
  expect(kod).toBe(BEZ_AWARII);
  zajety.close();
});

test('po awarii serwera zapis wraca sam', async ({ odSrodka }) => {
  const { app, okno } = await odSrodka();
  const zdrowie = () => okno.evaluate(() => fetch('/api/zdrowie').then((o) => o.ok, () => false));
  await expect.poll(zdrowie).toBe(true);
  await app.evaluate(({ app: a }) => { process.kill(a.getAppMetrics().find((p) => p.name === 'Strzemię, zapis')!.pid, 'SIGKILL'); });
  await expect.poll(zdrowie).toBe(true);
  await zacznijOdBelki(okno);
  await wpiszSile(okno, '33');
  await expect(okno.getByText('Zapisano', { exact: true })).toBeAttached();
});

test('serwer, który pada raz za razem, kończy się jednym zdaniem', async ({ odSrodka }) => {
  const { app } = await odSrodka();
  const wyjscie: string[] = [];
  app.process().stderr!.on('data', (d: Buffer) => wyjscie.push(String(d)));
  await app.evaluate(({ app: a }) => {
    const serwer = { zabijChybaZeSamJuzKonczy: (pid: number): boolean => { try { return process.kill(pid, 'SIGKILL'); } catch { return false; } } };

    setInterval(() => { for (const p of a.getAppMetrics()) if (p.name === 'Strzemię, zapis') serwer.zabijChybaZeSamJuzKonczy(p.pid); }, 100);
  });
  await once(app.process(), 'exit');
  expect(wyjscie.join('').match(/Strzemię nie wystartowało/g)).toHaveLength(1);
});

test('zestaw belek liczy się w wątkach także z paczki', async ({ odSrodka }) => {
  const { okno } = await odSrodka();
  const zestaw = await okno.evaluate(async () => {
    const o = await fetch('/api/zestawy', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ liczba: 20, ziarno: 7, zakres: 'podstawowy' }) });
    return { status: o.status, tresc: await o.json() as unknown };
  });
  expect(zestaw).toMatchObject({ status: 201, tresc: { liczba: 20, ziarno: 7 } });
});

test('program od startu do zamknięcia nie łączy się z niczym poza tym komputerem', async ({ otworz }) => {
  const pulapka = await zastawPulapke();

  const { okno, zamknij } = await otworz([pulapka.przelacznik]);

  await zacznijOdBelki(okno);
  await odczekaj(3000);
  await zamknij();
  await pulapka.zamknij();
  expect(pulapka.ktoProbowal()).toEqual([]);
});

test('strona nie wychodzi poza program', async ({ odSrodka }) => {
  const { app, okno } = await odSrodka();
  await app.evaluate(({ shell }) => {
    const otwarte: string[] = [];
    Object.assign(globalThis, { otwarte });
    shell.openExternal = async (url) => { otwarte.push(url); };
  });
  const wynik = await okno.evaluate(async () => {
    window.open('https://example.com/a');
    window.open('http://example.com/b');
    window.open('file:///etc/passwd');
    location.href = 'https://example.com/c';
    await new Promise((r) => setTimeout(r, 300));
    return {
      adres: location.href, node: [typeof (globalThis as { require?: unknown }).require, typeof (globalThis as { process?: unknown }).process],
      most: Object.keys((globalThis as unknown as { pulpit: object }).pulpit), poza: (await fetch('/%2e%2e/main.mjs')).status, obca: await fetch('https://example.com').then(() => true, () => false),
      powiadomienia: await Notification.requestPermission(),
    };
  });
  expect(wynik).toEqual({ adres: 'strzemie://app/', node: ['undefined', 'undefined'], most: ['sluchaj', 'zapiszPdf', 'zapisane'], poza: 404, obca: false, powiadomienia: 'denied' });
  expect(await app.evaluate(() => (globalThis as unknown as { otwarte: string[] }).otwarte)).toEqual(['https://example.com/a']);
  expect(app.windows()).toHaveLength(1);
});

test('inny program dostaje adres i token po stdio, a bez tokenu nic', async ({ otworz, miejsce }) => {
  const katalog = katalogProgramu();
  const zapytaj = () => promisify(execFile)(plikProgramu(katalog), [join(plikAsar(katalog), 'dist/polaczenie.cjs')], { env: { ...miejsce.env, ELECTRON_RUN_AS_NODE: '1' } });
  await expect(zapytaj()).rejects.toMatchObject({ code: 1, stderr: 'Strzemię nie jest otwarte.\n' });

  const { okno, zamknij } = await otworz();
  await expect(okno.getByRole('heading', { name: 'Co chcesz policzyć?' })).toBeVisible();
  await expect.poll(() => zapytaj().then(() => 'odpowiada', () => 'jeszcze nie')).toBe('odpowiada');

  const { adres, token } = JSON.parse((await zapytaj()).stdout) as { adres: string; token: string };
  expect(await (await fetch(`${adres}/api/projekty`, { headers: { authorization: `Bearer ${token}` } })).json()).toEqual([]);
  expect((await fetch(`${adres}/api/projekty`)).status).toBe(401);
  await zamknij();
  await expect(zapytaj()).rejects.toMatchObject({ code: 1 });
});
