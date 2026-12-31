import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { join } from 'node:path';
import { setImmediate as nastepnyObrot } from 'node:timers/promises';

interface Zdarzenie {
  readonly senderFrame: { readonly url: string };
  readonly sender: { readonly printToPDF: () => Promise<string> };
}

type Nasluch = (zdarzenie: Zdarzenie, nazwa: string) => Promise<void>;

const ATRAPA = 'atrapa:electron';

const EKRAN = { id: 1, workArea: { x: 0, y: 0, width: 1440, height: 900 } };

const [katalog = '.'] = process.argv.slice(2);

const plik = join(katalog, 'notka.pdf');

const nasluch = new Map<string, Nasluch>();

const wybor = Promise.withResolvers<{ readonly filePath: string }>();

let naEkranie = 'podgląd z chwili kliknięcia';

const nic = (): void => undefined;

class OknoNaNiby {
  readonly webContents = { on: nic, send: nic, setWindowOpenHandler: nic };

  readonly on = nic;

  readonly once = nic;

  readonly loadURL = () => Promise.resolve();
}

const electron = {
  app: { setPath: nic, setAboutPanelOptions: nic, setAppUserModelId: nic, getVersion: () => '0', getPath: () => katalog, commandLine: { appendSwitch: nic }, requestSingleInstanceLock: () => true, on: nic, whenReady: () => Promise.resolve(), quit: nic, isPackaged: true },
  BrowserWindow: OknoNaNiby,
  Menu: { setApplicationMenu: nic, buildFromTemplate: nic },
  clipboard: {},
  dialog: { showSaveDialog: () => wybor.promise },
  ipcMain: { on: nic, handle: (kanal: string, f: Nasluch) => nasluch.set(kanal, f) },
  protocol: { registerSchemesAsPrivileged: nic, handle: nic },
  screen: { getPrimaryDisplay: () => EKRAN, getAllDisplays: () => [EKRAN] },
  session: { defaultSession: { on: nic, setPermissionRequestHandler: nic, setPermissionCheckHandler: nic, webRequest: { onBeforeRequest: nic } } },
  shell: {},
  utilityProcess: { fork: () => ({ on: nic, once: nic, postMessage: nic, kill: nic }) },
};

Object.assign(globalThis, { electron, ADRES_AKTUALIZACJI: null });

registerHooks({
  resolve: (nazwa, kontekst, dalej) => (nazwa === 'electron' ? { url: ATRAPA, shortCircuit: true } : dalej(nazwa, kontekst)),
  load: (url, kontekst, dalej) => (url === ATRAPA ? { format: 'module', shortCircuit: true, source: `export const { ${Object.keys(electron).join(', ')} } = globalThis.electron;` } : dalej(url, kontekst)),
});

const doczekaj = async (czy: () => boolean): Promise<void> => {
  while (!czy()) await nastepnyObrot();
};

const wPliku = (): string => readFileSync(plik, { encoding: 'utf8', flag: 'a+' });

async function wybierzMiejsceGdyDokumentSieZmienil(): Promise<void> {
  await doczekaj(() => nasluch.has('pulpit-pdf'));
  await nasluch.get('pulpit-pdf')?.({ senderFrame: { url: 'strzemie://app/' }, sender: { printToPDF: () => Promise.resolve(naEkranie) } }, 'notka.pdf');
  naEkranie = 'inny dokument, a kartki jeszcze się układają';
  wybor.resolve({ filePath: plik });
  await doczekaj(() => wPliku() !== '');
}

await import('../src/main.ts');

await wybierzMiejsceGdyDokumentSieZmienil();

process.stdout.write(wPliku());

process.exit(0);
