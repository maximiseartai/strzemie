/** Start programu. Okno i serwer ruszają równocześnie, a okno pokazuje się dopiero wtedy, gdy oba są gotowe. */
import { existsSync, renameSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as czekaj } from 'node:timers/promises';
import { app, clipboard, dialog, ipcMain, session, shell, type BrowserWindow, type WebContents } from 'electron';
import type { Wiadomosc } from '../../web/src/api/pulpit-umowa.ts';
import { sprawdzAktualizacje } from './aktualizacje.ts';
import { NAPIS, opiszAwarie, trescBledu } from './awaria.ts';
import { nieLaczSieZInternetem } from './bez-internetu.ts';
import { katalogDanych, katalogProfilu } from './dane.ts';
import { dawneBazy } from './dawne-bazy.ts';
import { zapiszKrok } from './dziennik.ts';
import { mozeSkonczycOdRazu, skonczBezPorzadkowElectrona } from './koniec.ts';
import { ustawMenu } from './menu.ts';
import { opcjeZapisu, utworzOkno, W_TLE, zapytaj, zabezpiecz, zapamietajKatalog, zapisyDoPlikow } from './okno.ts';
import { usunPolaczenie, zapiszPolaczenie } from './plik-polaczenia.ts';
import { ADRES, jestNasz, katalogStrony, obsluzSchemat, zglosSchemat } from './protokol.ts';
import { BladSerwera, uruchomSerwer, type Serwer } from './serwer.ts';
import { gdyPlikSieZwolni } from './zajety-plik.ts';
import { linkZTekstu, wczytajPlik, zArgumentow, type DoOtwarcia } from './z-systemu.ts';

const dane = katalogDanych();
const profil = katalogProfilu();

const plikBazy = join(dane, 'strzemie.db');

let okno: BrowserWindow | null = null;
let serwer: Serwer | null = null;

let strona: ReturnType<typeof obsluzSchemat> | null = null;

/** Strona już słucha. Wcześniej wiadomości czekają, bo plik z Findera przychodzi przed oknem. */
let slucha = false;
const czekaja: Wiadomosc[] = [];

app.setPath('userData', profil);
if (W_TLE && process.platform === 'darwin') app.setActivationPolicy('prohibited');
// Bez karty graficznej, na przykład w maszynie wirtualnej, bryłę policzy procesor. Chromium boi się tego przy obcych stronach, a tu jest tylko nasza.
app.commandLine.appendSwitch('enable-unsafe-swiftshader');
app.commandLine.appendSwitch('lang', 'pl');

zglosSchemat();

nieLaczSieZInternetem();

if (app.requestSingleInstanceLock()) {
  // Przed startem okna jeszcze nie ma, a zminimalizowane musi wrócić, żeby było widać, co się otworzyło.
  const zFindera = (e: Electron.Event, co: DoOtwarcia): void => {
    e.preventDefault();
    if (slucha) pokaz();
    void otworz(co);
  };
  app.on('open-file', (e, sciezka) => zFindera(e, { pliki: [sciezka], linki: [] }));
  app.on('open-url', (e, url) => zFindera(e, zArgumentow([url], '')));
  app.on('second-instance', (_e, argumenty, katalog) => {
    pokaz();
    void otworz(zArgumentow(argumenty.slice(1), katalog));
  });
  void app.whenReady().then(start);
} else app.quit();

function wyslij(w: Wiadomosc): void {
  if (slucha) okno!.webContents.send('pulpit', w);
  else czekaja.push(w);
}

async function otworz({ pliki, linki }: DoOtwarcia): Promise<void> {
  for (const link of linki) wyslij({ link });
  for (const p of pliki) {
    try {
      wyslij({ plik: await wczytajPlik(p) });
    } catch (e) {
      powiedz(trescBledu(e));
    }
  }
}

const zapytajONowsza = async (nowsza: string, obecna: string): Promise<boolean> => (await zapytaj(okno, { type: 'question', message: `Jest nowsza wersja Strzemienia: ${nowsza}. Pobrać ją?`, detail: `Masz wersję ${obecna}. Nowsza założy się, gdy zamkniesz program. Projekty zostaną.`, buttons: ['Pobierz', 'Nie teraz'], defaultId: 0, cancelId: 1, noLink: true })) === 0;

const powiedz = (message: string, detail?: string, type: 'warning' | 'info' = 'warning'): void => void zapytaj(okno, { type, message, ...(detail ? { detail } : {}) });

function pokaz(): void {
  if (W_TLE) return;
  if (okno?.isMinimized()) okno.restore();
  okno?.show();
  zapiszKrok('okno pokazane');
  okno?.focus();
}

const NAJDLUZEJ_BEZ_OKNA_MS = 1500;

let programWystartowal = false;

async function start(): Promise<void> {
  zapiszKrok('Electron gotowy');
  const pierwszyRaz = !existsSync(plikBazy);
  app.setAboutPanelOptions({
    applicationName: 'Strzemię', applicationVersion: app.getVersion(), version: '', copyright: 'Badanie konstrukcji żelbetowych według PN-EN 1992-1-1.',
    credits: 'Wyników nie używaj bez sprawdzenia do prawdziwych projektów.',
  });
  app.setAppUserModelId('io.github.maximiseartai.strzemie');
  zabezpiecz();
  ustawMenu({ polecenie: (polecenie) => { pokaz(); wyslij({ polecenie }); }, otworzPlik, otworzLinkZeSchowka, dodajZInnejBazy, pokazDane: () => void shell.openPath(dane) });
  serwer = wystartujSerwer();
  strona = obsluzSchemat(katalogStrony(), () => serwer!.polaczenie());

  const nowe = utworzOkno(join(profil, 'okno.json'));
  okno = nowe;
  zapisyDoPlikow(nowe);
  ipcMain.on('pulpit-slucha', (e) => {
    if (!jestNasz(e.senderFrame?.url ?? '')) return;
    slucha = true;
    zapiszKrok('strona słucha');
    for (const w of czekaja.splice(0)) wyslij(w);
  });
  ipcMain.handle('pulpit-pdf', async (e, nazwa: unknown) => {
    if (jestNasz(e.senderFrame?.url ?? '') && typeof nazwa === 'string') await zapiszPdf(e.sender, nazwa);
  });
  nowe.webContents.on('did-start-navigation', (e) => { if (e.isMainFrame && !e.isSameDocument) slucha = false; });
  nowe.webContents.on('render-process-gone', (_e, { reason }) => { if (reason !== 'clean-exit') void poAwariiOkna(); });
  zapiszPrzedZamknieciem(nowe);
  nowe.on('closed', () => { okno = null; zapiszKrok('okno zamknięte'); });

  void otworz(zArgumentow(process.argv.slice(1), process.cwd()));
  const narysowane = new Promise<void>((gotowe) => nowe.once('ready-to-show', gotowe));
  nowe.loadURL(ADRES).catch(() => powiedz('Nie udało się wczytać programu. Zainstaluj Strzemię jeszcze raz.'));
  if (!(await serwerWstal())) return;
  zapiszKrok('serwer gotowy');
  programWystartowal = true;
  await Promise.race([narysowane.then(() => zapiszKrok('okno narysowane')), czekaj(NAJDLUZEJ_BEZ_OKNA_MS)]);
  pokaz();
  if (pierwszyRaz) await zaproponujPrzeniesienie(dawneBazy(homedir()));
  void sprawdzAktualizacje({ czyPobrac: zapytajONowsza, nieUdaloSie: () => powiedz('Nie udało się pobrać nowszej wersji.', 'Zostaje ta, którą masz. Przy następnym uruchomieniu program zapyta jeszcze raz.') }).catch(() => {});
}

// ---------------------------------------------------------------- serwer

const wystartujSerwer = (): Serwer => uruchomSerwer(plikBazy, join(profil, 'strzemie.db'), Number(process.env.STRZEMIE_PORT ?? 0), (p) => zapiszPolaczenie(dane, { ...p, pid: process.pid }), () => void serwerWstal());

let czekanie: Promise<boolean> | null = null;
/** Pyta tak długo, aż serwer wstanie albo ktoś zamknie program. Start i awaria mogą zapytać naraz, a okno ma być jedno. */
const serwerWstal = (): Promise<boolean> => (czekanie ??= pytajOSerwer().finally(() => { czekanie = null; }));

async function pytajOSerwer(): Promise<boolean> {
  for (;;) {
    try {
      await serwer!.polaczenie();
      return true;
    } catch (e) {
      if (!(e instanceof BladSerwera)) throw e;
      const { powod, message } = e;
      const { zdanie, szczegoly, wyjscia } = opiszAwarie(powod, message, plikBazy);
      const wybor = await zapytaj(null, { type: 'error', message: zdanie, detail: szczegoly, buttons: wyjscia.map((w) => NAPIS[w]), defaultId: 0, cancelId: wyjscia.indexOf('zamknij'), noLink: true });
      switch (wyjscia[wybor]) {
        case 'pokaz':
          shell.showItemInFolder(plikBazy);
          continue;
        case 'odNowa':
        case 'ponow':
          break;
        case 'zamknij':
        case undefined:
          app.quit();
          return false;
      }
      await serwer!.zamknij();

      if (wyjscia[wybor] === 'odNowa') await odlozUszkodzonaPoZamknieciuSerwera();
      serwer = wystartujSerwer();
    }
  }
}

/** Uszkodzonego pliku nie kasujemy, bo ktoś może z niego jeszcze coś odzyskać. */
async function odlozUszkodzonaPoZamknieciuSerwera(): Promise<void> {
  const znacznik = new Date().toISOString().slice(0, 19).replaceAll(':', '-');
  for (const koncowka of ['', '-wal', '-shm']) if (existsSync(plikBazy + koncowka)) await gdyPlikSieZwolni(() => renameSync(plikBazy + koncowka, join(dane, `strzemie-uszkodzona-${znacznik}.db${koncowka}`)));
}

async function poAwariiOkna(): Promise<void> {
  const wybor = await zapytaj(null, { type: 'error', message: 'Okno Strzemienia przestało działać.', detail: 'Praca zapisuje się sama, więc po ponownym otwarciu będzie na miejscu.', buttons: ['Otwórz ponownie', 'Zamknij'], defaultId: 0, cancelId: 1, noLink: true });
  if (wybor === 0) okno?.reload();
  else app.quit();
}

// ---------------------------------------------------------------- polecenia, które potrzebują systemu

async function otworzPlik(): Promise<void> {
  pokaz();
  const { filePaths } = await dialog.showOpenDialog(okno!, { filters: [{ name: 'Projekt Strzemienia', extensions: ['json'] }], properties: ['openFile'] });
  await otworz({ pliki: filePaths, linki: [] });
}

async function otworzLinkZeSchowka(): Promise<void> {
  pokaz();
  const link = linkZTekstu(await clipboard.readText());
  if (link) wyslij({ link });
  else powiedz('W schowku nie ma linku do Strzemienia.', 'Skopiuj cały link i spróbuj jeszcze raz.');
}

/** Plik powstaje od razu, z tego, co strona pokazuje w chwili kliknięcia. Rozmiar kartki podaje strona: notka ma A4, a rysunek prętów nawet A1. */
async function zapiszPdf(kartki: WebContents, nazwa: string): Promise<void> {
  const plik = await kartki.printToPDF({ preferCSSPageSize: true, printBackground: true }).catch(() => null);

  if (plik) void zapiszGotowyPdf(nazwa, plik);
  else powiedz('Plik PDF nie powstał.', 'Spróbuj jeszcze raz.');
}

async function zapiszGotowyPdf(nazwa: string, plik: Buffer): Promise<void> {
  const { filePath } = await dialog.showSaveDialog(okno!, opcjeZapisu(nazwa));
  if (!filePath) return;

  try {
    await writeFile(filePath, plik);
    zapamietajKatalog(filePath);
  } catch {
    powiedz('Nie udało się zapisać pliku PDF.', 'Zamknij go, jeżeli jest otwarty w innym programie, albo wybierz inny folder.');
  }
}

const projektow = (n: number): string => (n === 1 ? '1 projekt' : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? `${n} projekty` : `${n} projektów`);

/** Raz, przy pierwszym uruchomieniu. Potem zostaje pozycja w menu Plik. */
async function zaproponujPrzeniesienie(bazy: readonly string[]): Promise<void> {
  for (const baza of bazy) {
    const ile = await serwer!.ileNowych(baza).catch(() => 0);
    if (ile === 0) continue;
    const wybor = await zapytaj(okno, { type: 'question', message: `Na tym komputerze masz ${projektow(ile)} z wersji uruchamianej przez npm start. Skopiować je tutaj?`, detail: `${baza}\n\nTamta wersja zostanie bez zmian.`, buttons: ['Skopiuj', 'Nie teraz'], defaultId: 0, cancelId: 1, noLink: true });
    if (wybor === 0) await przenies(baza);
  }
}

async function dodajZInnejBazy(): Promise<void> {
  pokaz();
  const { filePaths: [baza] } = await dialog.showOpenDialog(okno!, { message: 'Wskaż plik strzemie.db', filters: [{ name: 'Baza Strzemienia', extensions: ['db'] }], properties: ['openFile'] });
  if (baza) await przenies(baza);
}

async function przenies(baza: string): Promise<void> {
  try {
    const ile = await serwer!.przenies(baza);
    if (ile === 0) powiedz('Wszystkie projekty z tej bazy już tu są.', undefined, 'info');
    // Lista od razu pokazuje, co doszło.
    else wyslij({ polecenie: 'projekty' });
  } catch (e) {
    powiedz('Nie da się skopiować projektów z tego pliku.', trescBledu(e));
  }
}

// ---------------------------------------------------------------- koniec

/** Tyle czeka okno, gdy strona albo serwer nie odpowiada. Zapis trwa zwykle kilka milisekund. */
const NAJDLUZSZY_ZAPIS = 2000;

let wszystkoWBazie = false;

/** Zapis rusza dopiero po chwili ciszy, więc kto zmienił coś i od razu zamyka okno, straciłby tę zmianę. */
function zapiszPrzedZamknieciem(o: BrowserWindow): void {
  let zapisane = false;
  const zamknij = (): void => {
    if (zapisane || o.isDestroyed()) return;
    zapisane = true;
    zapiszKrok('strona skończyła zapis albo minął na niego czas');
    // Chromium odkłada zapis pamięci strony na później, a po zamknięciu programu tego później już nie ma.
    session.defaultSession.flushStorageData();
    o.close();
  };
  o.on('close', (e) => {
    if (zapisane || !slucha) return;
    e.preventDefault();

    zapiszKrok('okno pyta stronę o niezapisane zmiany');
    wyslij({ zamykanie: true });
    setTimeout(zamknij, NAJDLUZSZY_ZAPIS);
  });
  ipcMain.on('pulpit-zapisane', (_zdarzenie, wBazie: boolean) => {
    wszystkoWBazie = wBazie;
    zamknij();
  });
}

const NAJDLUZSZE_WYSYLANIE_MS = 1500;

const CHWILA_NA_WATEK_ELECTRONA_MS = 400;

async function stronaWyszla(): Promise<void> {
  await Promise.race([strona?.wszystkoWyszlo(), czekaj(NAJDLUZSZE_WYSYLANIE_MS)]);
  await czekaj(CHWILA_NA_WATEK_ELECTRONA_MS);
}

// Jedno okno to cały program, także na Macu.
app.on('window-all-closed', () => app.quit());

app.on('before-quit', () => zapiszKrok('prośba o koniec programu'));

app.on('quit', () => zapiszKrok('koniec programu'));

const TYLE_TRWA_ZAPIS_PAMIECI_OKNA_MS = 250;

async function skonczPoZamknieciuSerwera(): Promise<void> {
  zapiszKrok('serwer zamknięty');
  app.releaseSingleInstanceLock();

  if (mozeSkonczycOdRazu({ system: process.platform, programWystartowal, wszystkoWBazie })) {
    session.defaultSession.flushStorageData();
    await czekaj(TYLE_TRWA_ZAPIS_PAMIECI_OKNA_MS);
    app.once('quit', skonczBezPorzadkowElectrona);
  }

  app.quit();
}

let zamkniete = false;
app.on('will-quit', (e) => {
  if (zamkniete || !serwer) return;
  e.preventDefault();
  zamkniete = true;
  usunPolaczenie(dane);
  zapiszKrok('zamykam serwer');
  void Promise.all([serwer.zamknij(), stronaWyszla()]).then(skonczPoZamknieciuSerwera);
});
