import { readFile } from 'node:fs/promises';
import type { Locator, Page } from '@playwright/test';
import { STARTOWA, wytrzyma, zSila } from './silnik.ts';
import { doDruku, expect, ileUniesie, menuBelki, odpowiedz, otworzGrupe, otworzWidok, test, ustawSile, wpisz, zMenu, zapisana, zmienNazwe, type Serwer } from './zaplecze.ts';

test('zmieniona belka zapisuje się sama, przetrwa odświeżenie i otwiera się z listy projektów', async ({ page, serwer }) => {
  await page.goto('/');
  await zmienNazwe(page, 'Podciąg w garażu');
  await ustawSile(page, 12);
  expect(await zapisana(page, serwer)).toEqual({ ...zSila({ P: 12 }), nazwa: 'Podciąg w garażu' });
  await page.reload();
  await expect(odpowiedz(page)).toHaveText(wytrzyma(zSila({ P: 12 })));
  await zMenu(page, 'Nowa belka');
  await expect(odpowiedz(page)).toHaveText(wytrzyma(STARTOWA));
  await zMenu(page, 'Projekty');
  await page.getByRole('dialog', { name: 'Projekty' }).getByRole('button', { name: /^Podciąg w garażu/ }).click();
  await expect(menuBelki(page)).toHaveText('Podciąg w garażu');
  await expect(odpowiedz(page)).toHaveText(wytrzyma(zSila({ P: 12 })));
});

async function naWysokosc(page: Page, h: string): Promise<void> {
  await otworzGrupe(page, 'Kształt');
  await wpisz(page.getByRole('textbox', { name: /^Wysokość/ }).first(), h);
}

/** Zapis dochodzi do serwera, ale odpowiedź nie wraca, zanim ktoś odświeży stronę. Tak jest na wolnym komputerze. */
for (const [co, pierwszy] of [['zmieniona belka', false], ['nowa belka', true]] as const) {
  test(`odświeżenie przed odpowiedzią serwera: ${co} nie kłóci się sama ze sobą`, async ({ page, serwer }) => {
    await page.goto('/');
    if (!pierwszy) {
      await ustawSile(page, 12);
      await zapisana(page, serwer);
    }
    let doszedl = false;
    await page.route('**/api/projekty**', async (trasa) => {
      if (doszedl || !['PUT', 'POST'].includes(trasa.request().method())) return trasa.continue();
      await trasa.fetch();
      doszedl = true;
    });
    await ustawSile(page, 14);
    await expect.poll(() => doszedl).toBe(true);
    await page.reload();
    await expect(odpowiedz(page)).toHaveText(wytrzyma(zSila({ P: 14 })));
    expect(await zapisana(page, serwer)).toEqual(zSila({ P: 14 }));
    await expect(page.getByRole('dialog')).toHaveCount(0);
    // Następna zmiana też ma się zapisać, a na liście stoi dalej jedna belka.
    await ustawSile(page, 9);
    await expect.poll(() => serwer.projekt()).toEqual(zSila({ P: 9 }));
    expect(await serwer.lista()).toHaveLength(1);
  });
}

test.describe('ta sama belka w dwóch oknach', () => {
  test.use({ spodziewane: /status of 409/ });

  /** W drugim oknie ktoś zapisał P = 20, a w pierwszym, które o tym nie wie, powstaje P = 5. */
  async function skonfliktuj(page: Page, drugie: Page, serwer: Serwer): Promise<Locator> {
    await page.goto('/');
    await ustawSile(page, 12);
    await zapisana(page, serwer);
    await drugie.goto('/');
    await zMenu(drugie, 'Projekty');
    await drugie.getByRole('dialog', { name: 'Projekty' }).getByRole('button', { name: /^Belka stropowa/ }).click();
    await expect(odpowiedz(drugie)).toHaveText(wytrzyma(zSila({ P: 12 })));
    await ustawSile(drugie, 20);
    expect(await zapisana(drugie, serwer)).toEqual(zSila({ P: 20 }));
    await ustawSile(page, 5);
    const okno = page.getByRole('dialog', { name: 'Która wersja ma zostać?' });
    await expect(okno).toBeVisible();
    expect(await serwer.projekt()).toEqual(zSila({ P: 20 }));
    return okno;
  }

  test('druga karta wraca do dawnej wysokości, a pierwsza zmienia nazwę: program pyta, a nie nadpisuje', async ({ page, context, serwer, isMobile }) => {
    test.skip(isMobile, 'dwie karty na komputerze');
    await page.goto('/');

    for (const h of [550, 600]) {
      await naWysokosc(page, String(h));
      await expect.poll(() => serwer.lista()).toHaveLength(1);
      await expect.poll(() => serwer.projekt()).toMatchObject({ przekroj: { h } });
    }

    const druga = await context.newPage();
    await druga.goto('/');
    await naWysokosc(druga, '550');
    await expect.poll(() => serwer.projekt()).toMatchObject({ przekroj: { h: 550 } });
    await page.bringToFront();
    await zmienNazwe(page, 'Nazwa z pierwszej');
    await expect(page.getByRole('dialog', { name: 'Która wersja ma zostać?' })).toBeVisible();
    expect(await serwer.projekt()).toMatchObject({ przekroj: { h: 550 } });
  });

  test('zapisana moja wersja obok nowszej zostawia obie', async ({ page, drugieOkno, serwer }) => {
    const okno = await skonfliktuj(page, drugieOkno, serwer);
    await okno.getByRole('button', { name: 'Zapisz moją jako kopię' }).click();
    await expect(menuBelki(page)).toHaveText('Belka stropowa (kopia)');
    expect((await zapisana(page, serwer)).obciazenia).toEqual(zSila({ P: 5 }).obciazenia);
    expect((await serwer.lista()).map((w) => w.nazwa).sort()).toEqual(['Belka stropowa', 'Belka stropowa (kopia)']);
  });

  test('wybór nowszej pokazuje belkę z drugiego okna', async ({ page, drugieOkno, serwer }) => {
    const okno = await skonfliktuj(page, drugieOkno, serwer);
    await okno.getByRole('button', { name: 'Weź nowszą' }).click();
    await expect(odpowiedz(page)).toHaveText(wytrzyma(zSila({ P: 20 })));
    expect(await zapisana(page, serwer)).toEqual(zSila({ P: 20 }));
  });
});

test.describe('bez serwera', () => {
  test.use({ spodziewane: /ERR_CONNECTION_REFUSED|Could not connect to the server|due to access control checks/ });

  test('praca idzie dalej na każdym ekranie, a po powrocie serwera zmiany zapisują się same', async ({ page, serwer }) => {
    await page.goto('/');
    await expect(page.getByRole('slider', { name: 'Miejsce przekroju' })).toBeVisible();
    await page.waitForLoadState('networkidle');
    await serwer.zatrzymaj();
    await ustawSile(page, 12);
    await expect(page.getByRole('button', { name: 'Zapis tylko lokalny' })).toBeVisible();

    await otworzWidok(page, 'Wykresy');
    await expect(page.getByRole('img', { name: /^Moment zginający/ })).toBeVisible();
    await otworzWidok(page, 'Próba');
    await expect(page.getByRole('slider', { name: 'Obciążenie' })).toBeVisible();
    await otworzWidok(page, 'Obliczenia');
    await expect(page.getByRole('button', { name: /^Zginanie/ })).toBeVisible();
    await doDruku(page, 'Rozrysowanie prętów');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/kg stali$/);
    await otworzWidok(page, '3D');
    await ileUniesie(page);
    await expect(odpowiedz(page)).toHaveText(/^Uniesie jeszcze \d/);
    await doDruku(page, 'Notka z obliczeniami');
    await expect(page.getByRole('article')).toHaveCount(1);
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: 'Zapis tylko lokalny' }).click();
    const okno = page.getByRole('dialog', { name: 'Projekty' });
    await expect(okno).toContainText('Serwer nie odpowiada');
    await serwer.uruchom();
    await okno.getByRole('button', { name: 'Sprawdź ponownie' }).click();
    await expect(okno.getByRole('button', { name: /^Belka stropowa/ })).toBeVisible();
    expect(await zapisana(page, serwer)).toEqual(zSila({ P: 12 }));
  });
});

test('belka zapisana do pliku wraca z niego taka sama, a zły plik niczego nie psuje', async ({ page }) => {
  await page.goto('/');
  await ustawSile(page, 12);
  await zMenu(page, 'Projekty');
  const okno = page.getByRole('dialog', { name: 'Projekty' });
  const pobieranie = page.waitForEvent('download');
  await okno.getByRole('button', { name: 'Zapisz do pliku' }).click();
  const plik = await (await pobieranie).path();
  expect(JSON.parse(await readFile(plik, 'utf8'))).toEqual(zSila({ P: 12 }));
  await okno.getByRole('button', { name: 'Zamknij' }).click();
  await zMenu(page, 'Nowa belka');
  await expect(odpowiedz(page)).toHaveText(wytrzyma(STARTOWA));

  const otworz = async (zawartosc: { name: string; mimeType: string; buffer: Buffer }) => {
    await zMenu(page, 'Projekty');
    const wybor = page.waitForEvent('filechooser');
    await okno.getByRole('button', { name: 'Otwórz z pliku' }).click();
    await (await wybor).setFiles(zawartosc);
  };
  await otworz({ name: 'zepsuta.json', mimeType: 'application/json', buffer: Buffer.from('{"nazwa": "x"}') });
  await expect(page.getByText('Nie można otworzyć pliku „zepsuta.json”')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(odpowiedz(page)).toHaveText(wytrzyma(STARTOWA));
  await otworz({ name: 'belka.json', mimeType: 'application/json', buffer: await readFile(plik) });
  await expect(odpowiedz(page)).toHaveText(wytrzyma(zSila({ P: 12 })));
});

test('zmiana z karty zamkniętej od razu po wpisaniu trafia na listę z drugiego okna, a odświeżona karta nie zostawia drugiego wpisu', async ({ page, context, serwer }) => {
  await page.goto('/');
  await zmienNazwe(page, 'Zostaje otwarta');
  const druga = await context.newPage();
  await druga.goto('/');
  await zMenu(druga, 'Nowa belka');
  await zmienNazwe(druga, 'Zamknięta za szybko');
  await druga.reload();
  await expect.poll(async () => (await serwer.lista()).filter((w) => w.nazwa === 'Zamknięta za szybko').length).toBe(1);
  await ustawSile(druga, 13);
  await zmienNazwe(page, 'Nadal otwarta');
  await druga.goto('about:blank');
  await druga.close();
  await expect.poll(async () => {
    const wpis = (await serwer.lista()).find((w) => w.nazwa === 'Zamknięta za szybko');

    return wpis && ((await (await fetch(`${serwer.adres}/api/projekty/${wpis.id}`)).json()) as { projekt: typeof STARTOWA }).projekt.obciazenia;
  }).toEqual(zSila({ P: 13 }).obciazenia);
  expect((await serwer.lista()).map((w) => w.nazwa).toSorted()).toEqual(['Nadal otwarta', 'Zamknięta za szybko']);
});

test('karta opuszczona tuż po zmianie i otwarta przyciskiem wstecz ma tę zmianę, a na liście jest jedna belka', async ({ page, serwer }) => {
  await page.goto('/');
  await ustawSile(page, 14);
  await page.goto('about:blank');
  await page.goBack();
  await expect(odpowiedz(page)).toHaveText(wytrzyma(zSila({ P: 14 })));
  await expect.poll(() => serwer.lista()).toHaveLength(1);
  await expect.poll(() => serwer.projekt()).toEqual(zSila({ P: 14 }));
  await ustawSile(page, 9);
  await expect.poll(() => serwer.projekt()).toEqual(zSila({ P: 9 }));
  expect(await serwer.lista()).toHaveLength(1);
});
