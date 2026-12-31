import { app } from 'electron';

import { SZUKA_AKTUALIZACJI } from './aktualizacje.ts';

function nieSciagajSlownikowPisowni(): void {
  app.on('session-created', (sesja) => {
    sesja.setSpellCheckerEnabled(false);

    if (process.platform !== 'darwin') {
      sesja.setSpellCheckerLanguages([]);
    }
  });
}

function nieSzukajSerweraProxy(): void {
  app.commandLine.appendSwitch('no-proxy-server');
}

export function nieLaczSieZInternetem(): void {
  nieSciagajSlownikowPisowni();

  if (!SZUKA_AKTUALIZACJI) {
    nieSzukajSerweraProxy();
  }
}
