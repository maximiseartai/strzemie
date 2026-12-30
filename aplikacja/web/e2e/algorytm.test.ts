import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { AxeBuilder } from '@axe-core/playwright';
import { pl, policz, sprawdzenie, STARTOWA } from './silnik.ts';
import { expect, otworzGrupe, test, wpisz, zMenu } from './zaplecze.ts';

const ZBIORY = resolve(import.meta.dirname, '../../../eksperyment/zbiory');

test('wzory od AI obok wyniku programu, test, kod i przykłady, a dla nieznanej belki jedno zdanie', async ({ page, browserName }) => {
  await page.goto('/');
  await zMenu(page, 'Eksperyment: AI kontra program');
  const zdanie = page.getByRole('heading', { level: 1 });
  await expect(zdanie).toHaveText('W tej belce AI myli się najwyżej o 1%, ale testu na 2 000 belek nie zdało');
  const belka = policz(STARTOWA);
  const wiersz = (nazwa: string) => page.getByRole('row').filter({ has: page.getByRole('rowheader', { name: nazwa, exact: true }) });
  await expect(wiersz('Zginanie')).toContainText(`${pl(sprawdzenie(belka, 'zginanie').granica, 1)} kNm`);
  await expect(wiersz('Ścinanie')).toContainText(`${pl(sprawdzenie(belka, 'scinanie').granica, 1)} kN`);
  await expect(wiersz('Rysa')).toContainText(`${pl(sprawdzenie(belka, 'sgu-rysa').wartosc, 2)} mm`);

  await page.getByRole('button', { name: /^Test na/ }).click();
  await expect(page.getByRole('row', { name: /^Skręcanie/ })).toContainText('nie spełnia');
  await page.getByRole('button', { name: /^Czas obliczeń/ }).click();
  await expect(page.getByRole('row', { name: /^Program, cała belka/ })).toContainText('µs');
  await page.getByRole('button', { name: /^Kod/ }).click();
  await expect(page.getByRole('region', { name: 'Kod wzorów', exact: true })).toContainText('export function oblicz(b)');
  if (browserName === 'chromium') {
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.getByRole('button', { name: 'Kopiuj kod' }).click();
    await expect(page.getByRole('button', { name: 'Skopiowano' })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/^\/\/ Szybkie oszacowanie[\s\S]+return \{ y1, y2, y3, y4, y5 \};\n\}\n$/);
  }

  await page.getByRole('button', { name: /^Przykłady/ }).click();
  for (const [nazwa, plik] of [['CSV', 'testowy.csv'], ['JSON', 'testowy.json']] as const) {
    const pobieranie = page.waitForEvent('download');
    await page.getByRole('link', { name: `Test, ${nazwa}` }).click();
    const pobrany = await pobieranie;
    expect(pobrany.suggestedFilename()).toBe(`belki-${plik}`);
    expect(await readFile(await pobrany.path(), 'utf8')).toBe(await readFile(resolve(ZBIORY, plik), 'utf8'));
  }
  if (browserName === 'chromium') {
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
  }

  await page.goto('/');
  await otworzGrupe(page, 'Kształt');
  await wpisz(page.getByRole('textbox', { name: /^Wysokość/ }).first(), '900');
  await zMenu(page, 'Eksperyment: AI kontra program');
  await expect(zdanie).toHaveText('AI zna belki o wysokości od 300 do 800 mm, a ta ma 900 mm.');
  await expect(page.getByRole('row')).toHaveCount(0);
});
