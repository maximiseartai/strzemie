import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { app } from 'electron';

import { zapiszKrok } from './dziennik.ts';
import { mozeSieAktualizowac } from './kto-sie-aktualizuje.ts';
import { dlaczegoOdrzucic } from './podpis-windows.ts';

declare const ADRES_AKTUALIZACJI: string | null;

export const SZUKA_AKTUALIZACJI = ADRES_AKTUALIZACJI !== null;

const NOWSZA_CZEKA = 'nowsza wersja czeka na zamknięcie programu';

const BEZ_NUMERU_INSTALACJI = { 'x-user-staging-id': '' };

export interface RozmowaOAktualizacji {
  czyPobrac(nowsza: string, obecna: string): Promise<boolean>;
  nieUdaloSie(): void;
}

export async function sprawdzAktualizacje({ czyPobrac, nieUdaloSie }: RozmowaOAktualizacji): Promise<void> {
  if (ADRES_AKTUALIZACJI !== null && app.isPackaged) {
    const ustawieniaAktualizacji = await readFile(join(process.resourcesPath, 'app-update.yml'), 'utf8');

    if (!mozeSieAktualizowac({ system: process.platform, przenosna: process.env['PORTABLE_EXECUTABLE_DIR'] !== undefined, zeSklepu: process.windowsStore, ustawieniaAktualizacji })) {
      return;
    }

    const { autoUpdater, NsisUpdater } = (await import('electron-updater')).default;

    autoUpdater.autoDownload = false;
    autoUpdater.requestHeaders = BEZ_NUMERU_INSTALACJI;

    if (autoUpdater instanceof NsisUpdater) {
      autoUpdater.verifyUpdateCodeSignature = (wydawcy, plik) => dlaczegoOdrzucic(wydawcy, plik);
    }

    const wynik = await autoUpdater.checkForUpdates();

    if (wynik?.isUpdateAvailable === true && (await czyPobrac(wynik.updateInfo.version, app.getVersion()))) {
      await autoUpdater.downloadUpdate().then(() => zapiszKrok(NOWSZA_CZEKA), nieUdaloSie);
    }
  }
}
