/** Aktualizacje. Wyłączone: bez adresu podanego przy budowaniu ten kod nie trafia do paczki, a program o nic nie pyta. Jak je włączyć: docs/PULPIT.md. */
import { app } from 'electron';

/** Wstawia go `zbuduj.mjs` ze zmiennej STRZEMIE_AKTUALIZACJE. */
declare const ADRES_AKTUALIZACJI: string | null;

export const SZUKA_AKTUALIZACJI = ADRES_AKTUALIZACJI !== null;

export async function sprawdzAktualizacje(): Promise<void> {
  if (ADRES_AKTUALIZACJI !== null && app.isPackaged) {
    const { autoUpdater } = (await import('electron-updater')).default;
    autoUpdater.setFeedURL({ provider: 'generic', url: ADRES_AKTUALIZACJI });
    // Pobiera w tle, a zakłada przy zamknięciu programu, więc nikomu nie przerywa pracy.
    await autoUpdater.checkForUpdates();
  }
}
