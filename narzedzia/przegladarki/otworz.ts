import { chromium, type Browser } from '@playwright/test';

import { zajmijPrzegladarki } from './zamek.ts';

export async function otworzChromium(argumenty: readonly string[] = []): Promise<Browser> {
  const zwolnij = zajmijPrzegladarki();

  const przegladarka = await chromium.launch({ args: [...argumenty] });

  przegladarka.on('disconnected', zwolnij);

  return przegladarka;
}
