/** Każdy test ma pusty katalog domowy i własne dane, więc nie dotyka zainstalowanego Strzemienia ani projektów tego, kto go puszcza. */
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { _electron, expect, test as podstawa, type ElectronApplication, type Page } from '@playwright/test';
import { nowyProjekt, type Projekt } from '@strzemie/silnik';
import { katalogProgramu, KOPIA, plikProgramu } from './paczka.ts';
import { CIERPLIWOSC, srodowiskoJakPoDwukliku, uruchomProgram, type Uruchomiony } from './uruchom.ts';

export interface Miejsce {
  dom: string;
  dane: string;
  env: Record<string, string>;
}

/** Program uruchomiony tak jak dwuklikiem, bez żadnych zmian w paczce. */
export interface Otwarty {
  okno: Page;
  /** O co program zapytał w oknach systemu i co w nich powiedział. */
  pytania(): string[];
  wyjscie(): string;
  /** Zamyka program tak jak ⌘Q albo krzyżyk i czeka, aż skończy. */
  zamknij(): Promise<void>;
  wyrwijWtyczke(): Promise<void>;
}

interface Zaplecze {
  miejsce: Miejsce;
  otworz: (argumenty?: string[], odpowiedz?: string) => Promise<Otwarty>;
  /** Kopia, do której test może zajrzeć od środka. */
  odSrodka: () => Promise<{ app: ElectronApplication; okno: Page }>;
}

async function pokazBoUkryteDostajeKlatkeNaSekunde(app: ElectronApplication): Promise<void> {
  if (process.env.CI === undefined) return;

  await app.evaluate(({ BrowserWindow }) => {
    for (const okno of BrowserWindow.getAllWindows()) okno.showInactive();
  });
}

export const test = podstawa.extend<Zaplecze>({
  // Playwright wymaga tu rozpakowania, nawet pustego.
  miejsce: async ({}, use) => {
    const dom = await mkdtemp(join(tmpdir(), 'strzemie-pulpit-'));
    const dane = join(dom, 'dane');
    await use({ dom, dane, env: { ...srodowiskoJakPoDwukliku(), HOME: dom, USERPROFILE: dom, STRZEMIE_DANE: dane, STRZEMIE_W_TLE: '1' } });
    await rm(dom, { recursive: true, force: true, maxRetries: 5 });
  },
  otworz: async ({ miejsce }, use, info) => {
    const otwarte: Uruchomiony[] = [];

    await use(async (argumenty = [], odpowiedz = '') => {
      const program = await uruchomProgram({ plik: plikProgramu(katalogProgramu()), dane: miejsce.dane, argumenty, env: { ...miejsce.env, STRZEMIE_ODPOWIEDZ: odpowiedz } });

      otwarte.push(program);

      return { okno: program.okno, zamknij: program.zamknij, wyrwijWtyczke: program.ubij, wyjscie: program.wyjscie, pytania: () => program.wyjscie().split('\n').filter((w) => /projekt/.test(w)) };
    });

    if (info.status !== info.expectedStatus) await info.attach('wyjście programu', { body: otwarte.map((program) => program.wyjscie()).join('\n'), contentType: 'text/plain' });

    for (const program of otwarte) await program.ubij().catch(() => {});
  },
  odSrodka: async ({ miejsce }, use) => {
    const otwarte: ElectronApplication[] = [];
    await use(async () => {
      const app = await _electron.launch({ executablePath: plikProgramu(KOPIA), env: miejsce.env });
      otwarte.push(app);
      const okno = await app.firstWindow();
      okno.setDefaultTimeout(CIERPLIWOSC);
      await okno.waitForLoadState();
      await pokazBoUkryteDostajeKlatkeNaSekunde(app);

      return { app, okno };
    });
    for (const app of otwarte) await app.close().catch(() => {});
  },
});

export { expect };

export const projekt = (nazwa: string): Projekt => ({ ...nowyProjekt(), nazwa });
export const nazwaBelki = (okno: Page) => okno.locator('header button[aria-haspopup="menu"]').first();

export async function zacznijOdBelki(okno: Page): Promise<void> {
  await okno.getByRole('main').getByRole('button', { name: 'Belka', exact: true }).click();
  await expect(okno.getByRole('region', { name: 'Odpowiedź' }).getByRole('heading', { level: 1 })).toContainText('Belka wytrzyma');
}

const poleSily = (okno: Page) => okno.getByRole('textbox', { name: 'Słup na belce, wartość, kN' });
export async function otworzObciazenia(okno: Page) {
  const grupa = okno.getByRole('region', { name: 'Dane belki' }).getByRole('button', { name: /^Obciążenia/ }).and(okno.locator('[aria-keyshortcuts]'));
  if ((await grupa.getAttribute('aria-expanded')) !== 'true') await grupa.click();
  return poleSily(okno);
}

export async function wpiszSile(okno: Page, P: string): Promise<void> {
  const pole = await otworzObciazenia(okno);
  await pole.fill(P);
  await pole.press('Enter');
}

export const zMenu = (app: ElectronApplication, id: string) => app.evaluate(({ Menu }, pozycja) => Menu.getApplicationMenu()!.getMenuItemById(pozycja)!.click(), id);
