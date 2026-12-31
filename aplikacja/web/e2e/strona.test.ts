/** Wersja na zwykły hosting plików, podana z podkatalogu serwerem, który umie tylko oddać plik. Belki trzyma przeglądarka. */
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join, resolve } from 'node:path';
import type { Locator, Page } from '@playwright/test';
import { nowyProjekt, type Projekt } from '@strzemie/silnik';
import type { Json } from '@strzemie/edycja/json';
import { koduj } from '@strzemie/edycja/kod';
import { STARTOWA, wytrzyma, zSila } from './silnik.ts';
import {
  doDruku, expect, ileUniesie, menuBelki, odpowiedz, otworzWidok, test as podstawa, ustawSile, zMenu, zmienNazwe,
} from './zaplecze.ts';

const STRONA = resolve(import.meta.dirname, '../dist-strona');
const PODKATALOG = '/zajecia/belki/';

interface Hosting {
  adres: string;
  /** Odcina sieć: od tej chwili pod adresem nic nie odpowiada. */
  wylacz: () => Promise<void>;
}

const TYPY: Record<string, string> = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2' };

const test = podstawa.extend<{ hosting: Hosting }>({
  // Playwright wymaga tu rozpakowania, nawet pustego.
  hosting: async ({}, use) => {
    const serwer = createServer((zapytanie, odpowiedzSerwera) => {
      const { pathname } = new URL(zapytanie.url!, 'http://localhost');
      const plik = pathname.startsWith(PODKATALOG) ? join(STRONA, pathname.slice(PODKATALOG.length) || 'index.html') : '';
      readFile(plik).then(
        (tresc) => odpowiedzSerwera.writeHead(200, { 'content-type': TYPY[extname(plik).slice(1)] ?? 'application/octet-stream' }).end(tresc),
        () => odpowiedzSerwera.writeHead(404).end(),
      );
    }).listen(0, '127.0.0.1');
    await once(serwer, 'listening');
    const wylacz = async () => {
      if (!serwer.listening) return;
      serwer.close();
      serwer.closeAllConnections();
      await once(serwer, 'close');
    };
    await use({ adres: `http://localhost:${(serwer.address() as AddressInfo).port}${PODKATALOG}`, wylacz });
    await wylacz();
  },
  baseURL: async ({ hosting }, use) => use(hosting.adres),
  context: async ({ context, baseURL }, use) => {
    const obce: string[] = [];
    context.on('request', (r) => { if (!r.url().startsWith(baseURL!) && !/^(data|blob):/.test(r.url())) obce.push(r.url()); });
    await use(context);
    expect(obce, 'zapytania poza katalog strony').toEqual([]);
  },
});

const zapisano = (page: Page) => expect(page.getByText('Zapisano', { exact: true })).toBeAttached();
const zapiszUSiebie = (page: Page): Locator => page.getByRole('button', { name: 'Zapisz u siebie' });
const link = async (belka: Json): Promise<string> => `./#belka=${await koduj(belka)}`;

/** Wkleja tak jak człowiek, bo odczytu schowka przez stronę Safari nie pozwala włączyć w teście. */
async function zeSchowka(page: Page): Promise<string> {
  const pole = await page.evaluateHandle(() => {
    const e = document.body.appendChild(document.createElement('textarea'));
    e.style.position = 'fixed';
    e.focus();
    return e;
  });
  await page.keyboard.press('ControlOrMeta+V');
  await expect.poll(() => pole.evaluate((e) => e.value)).not.toBe('');
  return pole.evaluate((e) => { e.remove(); return e.value; });
}

async function projekty(page: Page): Promise<Locator> {
  await zMenu(page, 'Projekty');
  return page.getByRole('dialog', { name: 'Projekty' });
}

async function nazwyNaLiscie(page: Page, nazwy: string[]): Promise<void> {
  const okno = await projekty(page);
  await expect(okno.getByRole('listitem')).toHaveText(nazwy.map((n) => new RegExp(`^${n.replace(/[()]/g, '\\$&')}(otwarty|dzisiaj)`)));
  await okno.getByRole('button', { name: 'Zamknij' }).click();
  await expect(okno).toBeHidden();
}

test('belka zapisuje się w przeglądarce, przetrwa odświeżenie, a usuniętą można przywrócić', async ({ page }) => {
  await page.goto('./');
  await zmienNazwe(page, 'Podciąg w garażu');
  await ustawSile(page, 12);
  await zapisano(page);
  await page.reload();
  await expect(odpowiedz(page)).toHaveText(wytrzyma(zSila({ P: 12 })));
  await zMenu(page, 'Nowa belka');
  await expect(odpowiedz(page)).toHaveText(wytrzyma(STARTOWA));

  const okno = await projekty(page);
  await okno.getByRole('button', { name: 'Usuń „Podciąg w garażu”' }).click();
  await expect(okno.getByText('Belka zapisze się tu sama po pierwszej zmianie.')).toBeVisible();
  await page.getByRole('button', { name: 'Cofnij', exact: true }).click();
  await okno.getByRole('button', { name: /^Podciąg w garażu/ }).click();
  await expect(menuBelki(page)).toHaveText('Podciąg w garażu');
  await expect(odpowiedz(page)).toHaveText(wytrzyma(zSila({ P: 12 })));
});

test('druga karta otwarta tuż po zmianie nowej belki nie dodaje jej na listę drugi raz', async ({ page, context }) => {
  await page.goto('./');
  await zmienNazwe(page, 'Garaż');
  const druga = await context.newPage();
  await druga.goto('./');
  await zMenu(druga, 'Nowa belka');
  await zmienNazwe(druga, 'Taras');
  await zmienNazwe(page, 'Garaż na dwa auta');
  await zapisano(page);
  await zapisano(druga);
  const okno = await projekty(druga);
  await expect(okno.getByRole('listitem')).toHaveCount(2);
  await expect(okno.getByRole('listitem').filter({ hasText: /^Garaż na dwa auta/ })).toHaveCount(1);
  await expect(okno.getByRole('listitem').filter({ hasText: /^Taras/ })).toHaveCount(1);
});

test('dwie karty z tą samą belką: starsza niczego nie nadpisuje i pyta, co zostawić', async ({ page, context }) => {
  await page.goto('./');
  await ustawSile(page, 12);
  await zapisano(page);
  const druga = await context.newPage();
  await druga.goto('./');
  await expect(odpowiedz(druga)).toHaveText(wytrzyma(zSila({ P: 12 })));
  await ustawSile(druga, 20);
  await zapisano(druga);

  await page.bringToFront();
  await ustawSile(page, 5);
  const okno = page.getByRole('dialog', { name: 'Która wersja ma zostać?' });
  await okno.getByRole('button', { name: 'Zapisz moją jako kopię' }).click();
  await expect(menuBelki(page)).toHaveText('Belka stropowa (kopia)');
  await zapisano(page);
  await nazwyNaLiscie(page, ['Belka stropowa (kopia)', 'Belka stropowa']);
  await (await projekty(page)).getByRole('button', { name: /^Belka stropowa dzisiaj/ }).click();
  await expect(odpowiedz(page)).toHaveText(wytrzyma(zSila({ P: 20 })));
});

test.describe('belka w linku', () => {
  test('skopiowany link otwiera ją w czystej przeglądarce, a na listę trafia dopiero na życzenie', async ({ page, context, browserName, drugieOkno }) => {
    // Chrome pozwala na to sam w karcie, na którą ktoś patrzy, ale nie w przeglądarce bez okna.
    if (browserName === 'chromium') await context.grantPermissions(['clipboard-write']);
    await page.goto('./');
    await zmienNazwe(page, 'Żebro grupy 3');
    await ustawSile(page, 12);
    await zMenu(page, 'Skopiuj link do belki');
    await expect(page.getByText('Skopiowano link')).toBeVisible();
    const adres = await zeSchowka(page);

    await drugieOkno.goto(adres);
    await expect(menuBelki(drugieOkno)).toHaveText('Żebro grupy 3');
    await expect(odpowiedz(drugieOkno)).toHaveText(wytrzyma(zSila({ P: 12 })));
    expect(new URL(drugieOkno.url()).hash).toBe('');
    const okno = await projekty(drugieOkno);
    await expect(okno.getByText('Belka zapisze się tu sama po pierwszej zmianie.')).toBeVisible();
    await okno.getByRole('button', { name: 'Zamknij' }).click();

    await drugieOkno.reload();
    await expect(menuBelki(drugieOkno)).toHaveText('Żebro grupy 3');
    await zapiszUSiebie(drugieOkno).click();
    await zapisano(drugieOkno);
    await expect(zapiszUSiebie(drugieOkno)).toBeHidden();
    await nazwyNaLiscie(drugieOkno, ['Żebro grupy 3']);
  });

  test('niczego nie nadpisuje, także belki o tej samej nazwie i zmiany sprzed chwili', async ({ page }) => {
    await page.goto('./');
    await ustawSile(page, 12);
    // Od razu, zanim zmiana zdąży zapisać się sama.
    await page.goto(await link(zSila({ P: 20 })));
    await expect(odpowiedz(page)).toHaveText(wytrzyma(zSila({ P: 20 })));
    await expect(menuBelki(page)).toHaveText('Belka stropowa 2');
    await nazwyNaLiscie(page, ['Belka stropowa']);
    await ustawSile(page, 5);
    await zapisano(page);
    await nazwyNaLiscie(page, ['Belka stropowa 2', 'Belka stropowa']);
    await (await projekty(page)).getByRole('button', { name: /^Belka stropowa dzisiaj/ }).click();
    await expect(odpowiedz(page)).toHaveText(wytrzyma(zSila({ P: 12 })));
  });

  test('gdy schowek jest zamknięty, link staje w pasku adresu', async ({ page, browserName, drugieOkno }) => {
    test.skip(browserName !== 'chromium', 'WebKit w teście zawsze pozwala kopiować.');
    await page.goto('./');
    await ustawSile(page, 12);
    await zMenu(page, 'Skopiuj link do belki');
    await expect(page.getByText('Link jest w pasku adresu')).toBeVisible();
    await drugieOkno.goto(page.url());
    await expect(odpowiedz(drugieOkno)).toHaveText(wytrzyma(zSila({ P: 12 })));
    await expect(zapiszUSiebie(drugieOkno)).toBeVisible();
  });

  test('ucięty link i zła belka mówią, co jest nie tak, a program działa dalej', async ({ page }) => {
    const zla: Projekt = { ...nowyProjekt(), przekroj: { ksztalt: 'prostokat', b: 300, h: -500 } };
    await page.goto((await link(STARTOWA)).slice(0, -40));
    await expect(page.getByText('Jest niepełny albo uszkodzony. Skopiuj go jeszcze raz w całości.')).toBeVisible();
    await expect(odpowiedz(page)).toHaveText(wytrzyma(STARTOWA));
    await page.goto(await link(zla));
    await expect(page.getByText('Brakujące lub błędne pola: przekroj.h.')).toBeVisible();
    await page.goto(await link({ html: '<img src=x onerror=alert(1)>' }));
    await expect(page.getByText(/^Brakujące lub błędne pola: wersja, nazwa, belka i \d+ więcej\.$/)).toBeVisible();
    await page.reload();
    await ustawSile(page, 12);
    await zapisano(page);
  });
});

test.describe('bez sieci', () => {
  test.use({ spodziewane: /ERR_CONNECTION_REFUSED|Could not connect to the server|Failed to load resource/ });

  test('po pierwszym otwarciu działa każdy widok', async ({ page, hosting }) => {
    await page.goto('./');
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    await hosting.wylacz();
    await otworzWidok(page, 'Wykresy');
    await expect(page.getByRole('img', { name: /^Moment zginający/ })).toBeVisible();
    await otworzWidok(page, 'Próba');
    await expect(page.getByRole('slider', { name: 'Obciążenie' })).toBeVisible();
    await otworzWidok(page, 'Obliczenia');
    await expect(page.getByRole('button', { name: /^Zginanie/ })).toBeVisible();
    await otworzWidok(page, '3D');
    await ileUniesie(page);
    await expect(odpowiedz(page)).toHaveText(/^Uniesie jeszcze \d/);
    await doDruku(page, 'Notka z obliczeniami');
    await expect(page.getByRole('article')).toHaveCount(1);
  });

  test('po pierwszym otwarciu działa zapis i ponowne otwarcie', async ({ page, context, hosting }) => {
    await page.goto('./');
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    await hosting.wylacz();
    await ustawSile(page, 12);
    await zapisano(page);

    await page.reload();
    await expect(odpowiedz(page)).toHaveText(wytrzyma(zSila({ P: 12 })));
    await page.close();
    const nowa = await context.newPage();
    await nowa.goto(await link(zSila({ P: 20 })));
    await expect(odpowiedz(nowa)).toHaveText(wytrzyma(zSila({ P: 20 })));
    await expect(nowa.getByRole('slider', { name: 'Miejsce przekroju' })).toBeVisible();
    await nazwyNaLiscie(nowa, ['Belka stropowa']);
  });
});

test.describe('gdy nie da się zapisać', () => {
  test.use({ spodziewane: /Failed to load resource|Quota/ });

  test('zablokowana pamięć przeglądarki: program działa, mówi o tym i zapisuje do pliku', async ({ page }) => {
    await page.addInitScript(() => {
      IDBFactory.prototype.open = () => { throw new DOMException('Access denied', 'SecurityError'); };
    });
    await page.goto('./');
    await ustawSile(page, 12);
    await page.getByRole('button', { name: 'Bez zapisu' }).click();
    const okno = page.getByRole('dialog', { name: 'Projekty' });
    await expect(okno).toContainText('Ta przeglądarka nie pozwala zapisywać.');
    const pobieranie = page.waitForEvent('download');
    await okno.getByRole('button', { name: 'Zapisz do pliku' }).click();
    expect((await pobieranie).suggestedFilename()).toBe('Belka stropowa.json');
  });

  test('pełna pamięć: zmiany czekają i zapisują się same, gdy zrobi się miejsce', async ({ page, context, browserName, baseURL }) => {
    test.skip(browserName !== 'chromium', 'Tylko Chromium pozwala ustawić wielkość pamięci.');
    const cdp = await context.newCDPSession(page);
    const { origin } = new URL(baseURL!);
    await cdp.send('Storage.overrideQuotaForOrigin', { origin, quotaSize: 1 });
    await page.goto('./');
    await ustawSile(page, 12);
    await expect(page.getByRole('button', { name: 'Bez zapisu' })).toBeVisible();
    await cdp.send('Storage.overrideQuotaForOrigin', { origin });
    await page.getByRole('button', { name: 'Bez zapisu' }).click();
    const okno = page.getByRole('dialog', { name: 'Projekty' });
    await expect(okno.getByRole('listitem')).toHaveText([/^Belka stropowaotwarty/]);
    await okno.getByRole('button', { name: 'Zamknij' }).click();
    await zapisano(page);
  });

  test('pełna pamięć: listę nadal widać, a usunięta belka robi miejsce tej otwartej', async ({ page }) => {
    await page.goto('./');
    await ustawSile(page, 12);
    await zapisano(page);
    await zMenu(page, 'Nowa belka');
    await expect(menuBelki(page)).toHaveText('Belka stropowa 2');
    await page.evaluate(() => {
      const { add, delete: usun } = IDBObjectStore.prototype;
      IDBObjectStore.prototype.add = () => { throw new DOMException('Brak miejsca', 'QuotaExceededError'); };
      IDBObjectStore.prototype.delete = function (klucz) {
        IDBObjectStore.prototype.add = add;
        return usun.call(this, klucz);
      };
    });
    await ustawSile(page, 20);
    await page.getByRole('button', { name: 'Bez zapisu' }).click();
    const okno = page.getByRole('dialog', { name: 'Projekty' });
    await expect(okno).toContainText('W przeglądarce skończyło się miejsce.');
    await okno.getByRole('button', { name: 'Usuń „Belka stropowa”' }).click();
    await okno.getByRole('button', { name: 'Zamknij' }).click();
    await zapisano(page);
    await nazwyNaLiscie(page, ['Belka stropowa 2']);
  });

  test('uszkodzona belka na liście nie zabiera reszty i nie znika sama', async ({ page }) => {
    await page.goto('./');
    await ustawSile(page, 12);
    await zapisano(page);
    await page.evaluate(() => new Promise<void>((ok, zle) => {
      const p = indexedDB.open('strzemie');
      p.onerror = () => zle(p.error);
      p.onsuccess = () => {
        const t = p.result.transaction('belki', 'readwrite');
        t.objectStore('belki').put({ id: 'zepsuta', nazwa: 'Zepsuta', rewizja: 1, zmieniono: new Date().toISOString(), projekt: { wersja: 1, nazwa: 'Zepsuta' } });
        t.oncomplete = () => { p.result.close(); ok(); };
      };
    }));
    await (await projekty(page)).getByRole('button', { name: /^Zepsuta/ }).click();
    await expect(page.getByText(/^Zapisana belka jest uszkodzona albo pochodzi z nowszej wersji programu\./)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(odpowiedz(page)).toHaveText(wytrzyma(zSila({ P: 12 })));
    await nazwyNaLiscie(page, ['Zepsuta', 'Belka stropowa']);
  });
});
