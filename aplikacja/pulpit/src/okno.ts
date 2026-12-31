/** Jedyne okno programu i to, czego nie wolno w nim zrobić. */
import { dirname, extname, join } from 'node:path';
import { app, BrowserWindow, dialog, screen, session, shell, type WebContents } from 'electron';
import { menuPola } from './menu.ts';
import { jestNasz } from './protokol.ts';
import { NAJMNIEJSZE, odczytajStan, ustawOkno, zapiszStan } from './stan-okna.ts';

/** Testy ustawiają to, żeby nie pokazywać okien na ekranie tego, kto je puszcza. Strona działa wtedy tak, jakby było ją widać. */
export const W_TLE = process.env.STRZEMIE_W_TLE === '1';

/** Wiadomość albo pytanie w oknie systemu, zwraca numer przycisku. W tle nikt nie odpowie, więc treść idzie na wyjście, a odpowiada za niego STRZEMIE_ODPOWIEDZ albo rezygnacja. */
export async function zapytaj(okno: BrowserWindow | null, opcje: Electron.MessageBoxOptions): Promise<number> {
  if (W_TLE) {
    process.stderr.write(`${opcje.message}\n`);
    const wybrany = opcje.buttons?.indexOf(process.env.STRZEMIE_ODPOWIEDZ ?? '') ?? -1;
    return wybrany === -1 ? (opcje.cancelId ?? 0) : wybrany;
  }
  await app.whenReady();
  return (await (okno ? dialog.showMessageBox(okno, opcje) : dialog.showMessageBox(opcje))).response;
}

export function utworzOkno(plikStanu: string): BrowserWindow {
  const glowny = screen.getPrimaryDisplay();
  const ekrany = [glowny, ...screen.getAllDisplays().filter((e) => e.id !== glowny.id)].map((e) => e.workArea);
  const { ramka, powiekszone } = ustawOkno(odczytajStan(plikStanu), ekrany);
  const okno = new BrowserWindow({
    ...ramka,
    minWidth: NAJMNIEJSZE.width,
    minHeight: NAJMNIEJSZE.height,
    show: false,
    backgroundColor: '#ffffff',
    webPreferences: {
      preload: join(import.meta.dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      navigateOnDragDrop: false,
      // Słowniki pobierałyby się z internetu.
      spellcheck: false,
      devTools: !app.isPackaged,
      backgroundThrottling: !W_TLE,
    },
  });

  let powiekszyPoPokazaniu = powiekszone;

  okno.once('show', () => {
    if (powiekszyPoPokazaniu) okno.maximize();
    powiekszyPoPokazaniu = false;
  });

  okno.on('close', () => zapiszStan(plikStanu, { ramka: okno.getNormalBounds(), powiekszone: powiekszyPoPokazaniu || okno.isMaximized() }));

  return okno;
}

/** Strona korzysta tylko z paczki. Wszystko, co wychodzi poza nią, kończy się tutaj, nawet gdyby zawiodła polityka treści. */
export function zabezpiecz(): void {
  const sesja = session.defaultSession;
  const wolno = (strona: WebContents | null, prawo: string) => prawo === 'clipboard-sanitized-write' && strona !== null && jestNasz(strona.getURL());
  sesja.setPermissionRequestHandler((strona, prawo, odpowiedz) => odpowiedz(wolno(strona, prawo)));
  sesja.setPermissionCheckHandler((strona, prawo) => wolno(strona, prawo));
  sesja.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*', 'ftp://*/*', 'file://*/*'] }, (_pytanie, odpowiedz) => odpowiedz({ cancel: true }));

  app.on('web-contents-created', (_zdarzenie, strona) => {
    const pilnuj = (e: { preventDefault(): void; url: string }): void => { if (!jestNasz(e.url)) e.preventDefault(); };
    strona.on('will-navigate', pilnuj);
    strona.on('will-frame-navigate', pilnuj);
    strona.on('will-redirect', pilnuj);
    strona.on('will-attach-webview', (e) => e.preventDefault());
    strona.setWindowOpenHandler(({ url }) => {
      if (URL.canParse(url) && new URL(url).protocol === 'https:') void shell.openExternal(url);
      return { action: 'deny' };
    });
    strona.on('context-menu', (_e, params) => menuPola(params)?.popup());
  });
}

const RODZAJE: Record<string, string> = { json: 'Projekt Strzemienia', pdf: 'PDF', csv: 'Tabela CSV', dxf: 'Rysunek DXF', svg: 'Rysunek SVG', png: 'Obraz PNG' };
let ostatniKatalog: string | null = null;

/** Okno zapisu zaczyna tam, gdzie ktoś zapisał poprzednim razem. */
function folderDokumentow(): string {
  try {
    return app.getPath('documents');
  } catch {
    return app.getPath('home');
  }
}

export function opcjeZapisu(nazwa: string): Electron.SaveDialogOptions {
  const rozszerzenie = extname(nazwa).slice(1);
  return {
    defaultPath: join(ostatniKatalog ?? folderDokumentow(), nazwa),
    ...(rozszerzenie ? { filters: [{ name: RODZAJE[rozszerzenie] ?? rozszerzenie.toUpperCase(), extensions: [rozszerzenie] }] } : {}),
  };
}

export const zapamietajKatalog = (plik: string): void => { ostatniKatalog = dirname(plik); };

/** Strona zapisuje pliki tak jak w przeglądarce, a tutaj każdy taki zapis pyta o miejsce w oknie systemu. */
export function zapisyDoPlikow(okno: BrowserWindow): void {
  session.defaultSession.on('will-download', (_zdarzenie, plik) => {
    plik.setSaveDialogOptions(opcjeZapisu(plik.getFilename()));
    plik.once('done', (_e, stan) => {
      if (stan === 'completed') zapamietajKatalog(plik.getSavePath());
      else if (stan === 'interrupted') void zapytaj(okno, { type: 'error', message: `Nie udało się zapisać pliku „${plik.getFilename()}”.`, detail: 'Wybierz inny folder albo sprawdź, czy na dysku jest miejsce.' });
    });
  });
}
