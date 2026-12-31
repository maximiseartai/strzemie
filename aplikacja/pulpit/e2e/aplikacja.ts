/** Każdy test ma pusty katalog domowy i własne dane, więc nie dotyka zainstalowanego Strzemienia ani projektów tego, kto go puszcza. */
import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { _electron, chromium, expect, test as podstawa, type Browser, type ElectronApplication, type Page } from '@playwright/test';
import { nowyProjekt, type Projekt } from '@strzemie/silnik';
import { katalogProgramu, KOPIA, plikProgramu } from './paczka.ts';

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
  /** Zamyka program tak jak ⌘Q albo krzyżyk i czeka, aż skończy. */
  zamknij(): Promise<void>;
}

interface Zaplecze {
  miejsce: Miejsce;
  otworz: (argumenty?: string[], odpowiedz?: string) => Promise<Otwarty>;
  /** Kopia, do której test może zajrzeć od środka. */
  odSrodka: () => Promise<{ app: ElectronApplication; okno: Page }>;
}

const srodowiskoJakPoDwukliku = (): Record<string, string> => Object.fromEntries(Object.entries(process.env as Record<string, string>).filter(([nazwa]) => nazwa !== 'NO_COLOR' && nazwa !== 'FORCE_COLOR'));

export const test = podstawa.extend<Zaplecze>({
  // Playwright wymaga tu rozpakowania, nawet pustego.
  miejsce: async ({}, use) => {
    const dom = await mkdtemp(join(tmpdir(), 'strzemie-pulpit-'));
    const dane = join(dom, 'dane');
    await use({ dom, dane, env: { ...srodowiskoJakPoDwukliku(), HOME: dom, USERPROFILE: dom, STRZEMIE_DANE: dane, STRZEMIE_W_TLE: '1' } });
    await rm(dom, { recursive: true, force: true, maxRetries: 5 });
  },
  otworz: async ({ miejsce }, use, info) => {
    const otwarte: { proces: ChildProcess; most: Browser }[] = [];
    let caleWyjscie = '';
    await use(async (argumenty = [], odpowiedz = '') => {
      await rm(join(miejsce.dane, 'DevToolsActivePort'), { force: true });
      const proces = spawn(plikProgramu(katalogProgramu()), ['--remote-debugging-port=0', ...argumenty], { env: { ...miejsce.env, STRZEMIE_ODPOWIEDZ: odpowiedz }, stdio: ['ignore', 'ignore', 'pipe'] });
      let wyjscie = '';
      proces.stderr.on('data', (d: Buffer) => { wyjscie += String(d); caleWyjscie += String(d); });
      const port = await poczekajNaPlik(join(miejsce.dane, 'DevToolsActivePort'));
      const most = await chromium.connectOverCDP(`http://127.0.0.1:${port.split('\n')[0]}`);
      otwarte.push({ proces, most });
      const okno = most.contexts()[0]!.pages()[0] ?? await most.contexts()[0]!.waitForEvent('page');
      okno.setDefaultTimeout(CIERPLIWOSC);
      await okno.waitForLoadState();
      return {
        okno,
        pytania: () => wyjscie.split('\n').filter((w) => /projekt/.test(w)),
        zamknij: async () => {
          const koniec = once(proces, 'exit');
          poprosOKoniec(proces);
          await koniec;
        },
      };
    });
    if (info.status !== info.expectedStatus) await info.attach('wyjście programu', { body: caleWyjscie, contentType: 'text/plain' });

    for (const { proces, most } of otwarte) {
      await most.close().catch(() => {});
      if (proces.exitCode === null && proces.signalCode === null) proces.kill('SIGKILL');
    }
  },
  odSrodka: async ({ miejsce }, use) => {
    const otwarte: ElectronApplication[] = [];
    await use(async () => {
      const app = await _electron.launch({ executablePath: plikProgramu(KOPIA), env: miejsce.env });
      otwarte.push(app);
      const okno = await app.firstWindow();
      okno.setDefaultTimeout(CIERPLIWOSC);
      await okno.waitForLoadState();
      return { app, okno };
    });
    for (const app of otwarte) await app.close().catch(() => {});
  },
});

export { expect };

const CIERPLIWOSC = process.env.CI ? 30_000 : 7_000;

/** `window.close()` ze strony się nie nadaje: wyładowuje ją, zanim program dowie się, że ktoś zamyka okno. */
function poprosOKoniec(proces: ChildProcess): void {
  if (process.platform === 'win32') spawn('taskkill', ['/PID', String(proces.pid)]);
  else proces.kill('SIGTERM');
}

async function poczekajNaPlik(sciezka: string): Promise<string> {
  let tresc = '';
  await expect.poll(async () => (tresc = await readFile(sciezka, 'utf8').catch(() => '')), { message: sciezka }).toContain('\n');
  return tresc;
}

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
