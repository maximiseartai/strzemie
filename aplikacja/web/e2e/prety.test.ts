import { readFile } from 'node:fs/promises';
import { rysunekDxf, wykazStali } from '@strzemie/silnik';
import { ile, jestObok, teksty } from './lista.ts';
import { kartki } from './papier.ts';
import { pl, policz, STARTOWA } from './silnik.ts';
import { dane, doDruku, expect, otworzGrupe, otworzSzczegoly, otworzWidok, test, zMenu } from './zaplecze.ts';

test('wykaz stali ma masę z silnika, a pobrany DXF to jego rysunek', async ({ page }) => {
  const wykaz = wykazStali(STARTOWA, policz(STARTOWA));
  await page.goto('/');
  await doDruku(page, 'Rozrysowanie prętów');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(`${pl(wykaz.masa, 0)} kg stali`);
  const wiersze = page.getByRole('table', { name: 'Wykaz stali' }).getByRole('row');
  await expect(wiersze).toHaveCount(wykaz.pozycje.length + 1);
  for (const [i, p] of wykaz.pozycje.entries()) await expect(wiersze.nth(i + 1).getByRole('cell').last()).toHaveText(pl(p.masa, 1));
  const pobieranie = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Pobierz DXF' }).click();
  const plik = await pobieranie;
  expect(plik.suggestedFilename()).toBe('Belka stropowa.dxf');
  expect(await readFile(await plik.path(), 'utf8')).toBe(rysunekDxf(STARTOWA, policz(STARTOWA)));
});

test('wydruk prętów ma tyle kartek, ile podgląd, w wybranym formacie', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Plik PDF potrafi zapisać tylko Chromium.');
  await page.goto('/');
  await doDruku(page, 'Rozrysowanie prętów');
  await page.getByRole('button', { name: 'Drukuj rysunek' }).click();
  const okno = page.getByRole('dialog', { name: 'Rozrysowanie prętów' });
  for (const [format, kartka] of [['A4', { szerokosc: 297, wysokosc: 210 }], ['A3', { szerokosc: 420, wysokosc: 297 }], ['A2', { szerokosc: 594, wysokosc: 420 }], ['A1', { szerokosc: 841, wysokosc: 594 }]] as const) {
    await okno.getByRole('button', { name: format }).click();
    await expect(okno.getByRole('article').first()).toContainText(/wymiary w mm/i);
    expect(await kartki(page)).toEqual(Array.from({ length: await ile(okno.getByRole('article')) }, () => kartka));
  }
});

test('arkusz rygla ma słupy zamiast podpór, wymiary podpór i światła, strzemię z wymiarami i wykaz, który się dodaje', async ({ page }) => {
  await page.goto('/');
  await zMenu(page, 'Nowa konstrukcja');
  await page.getByRole('button', { name: 'Rama z projektu', exact: true }).click();
  await otworzWidok(page, 'Obliczenia');
  await page.getByRole('region', { name: 'Rygle', exact: true }).getByRole('button').first().click();
  await doDruku(page, 'Rozrysowanie prętów');
  await page.getByRole('button', { name: 'Drukuj rysunek' }).click();
  const okno = page.getByRole('dialog', { name: 'Rozrysowanie prętów' });
  const widok = okno.getByRole('img', { name: /^Zbrojenie belki: Rygiel/ });
  await expect(widok.getByText('6 750', { exact: true })).toBeAttached();
  await expect(widok.getByText('450', { exact: true })).toHaveCount(2);
  await expect(okno.getByRole('img', { name: 'Kształt pozycji 2' })).toContainText('haki 135°, 50');
  const liczby = async (wiersz: string) => (await teksty(okno.getByRole('row', { name: new RegExp(`^${wiersz}`) }).getByRole('cell'))).slice(2).map((t) => Number(t.replace(/\s/g, '').replace(',', '.')));
  const [masy, razem] = [await liczby('Masa, kg'), await liczby('Masa stali B500SP, kg')];
  expect(masy.length).toBeGreaterThan(1);
  expect(masy.reduce((s, m) => s + m, 0)).toBeCloseTo(razem[0]!, 6);
});

test('belka bez prętów mówi, czego brakuje, i prowadzi do zbrojenia, a normę widać także stąd', async ({ page }) => {
  await page.goto('/');
  await otworzGrupe(page, 'Zbrojenie');
  for (const nazwa of [/^Dół/, /^Góra/]) {
    await dane(page).getByRole('button', { name: nazwa }).first().click();
    await dane(page).getByRole('button', { name: /^Usuń/ }).click();
  }
  while (await jestObok(dane(page), dane(page).getByRole('list').last().getByRole('button', { name: /–/ }))) {
    await dane(page).getByRole('list').last().getByRole('button', { name: /–/ }).first().click();
    await dane(page).getByRole('button', { name: /^Usuń/ }).click();
  }
  await doDruku(page, 'Rozrysowanie prętów');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ta belka nie ma prętów');
  await otworzSzczegoly(page, 'Norma');
  await expect(page.getByRole('combobox', { name: 'Pokazuj obciążenia' })).toBeVisible();
  await doDruku(page, 'Rozrysowanie prętów');
  await page.getByRole('button', { name: 'Dodaj: Pręty' }).click();
  await expect(dane(page).getByRole('button', { name: 'Dodaj: Pręty' })).toBeVisible();
});
