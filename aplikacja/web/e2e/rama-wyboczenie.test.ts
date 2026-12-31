import { statecznoscRamy, policzUklad } from '@strzemie/uklady';
import { zapisKrotko } from '@strzemie/silnik/zapis';
import { zbudujZaczatek } from '@strzemie/edycja/zaczatki';
import { bezUwag } from './axe.ts';
import { bledyOdstepow } from './odstepy-ekranu.ts';
import { rysunek } from './rysownik.ts';
import { jestObok } from './lista.ts';
import { expect, test } from './zaplecze.ts';

test.use({ pierwszyRaz: true });

test('wyboczenie ramy: mnożnik z silnika, postać w ruchu, który da się zatrzymać, i wiersz na każdy słup', async ({ page }) => {
  const policzony = policzUklad(zbudujZaczatek('rama'));

  if (!policzony.ok) throw new Error('Rama się nie policzyła.');
  const s = statecznoscRamy(policzony);

  if (!s.ok) throw new Error('Rama nie ma siły krytycznej.');

  await page.goto('/');
  await page.getByRole('button', { name: 'Rama', exact: true }).click();
  await expect(rysunek(page)).toBeVisible();
  await page.getByRole('button', { name: 'Wykresy', exact: true }).click();
  await page.getByRole('button', { name: 'Wyboczenie', exact: true }).click();

  const opis = page.getByRole('region', { name: 'Wyboczenie ramy' });
  const linia = page.locator('[data-ruch]');
  const ksztalt = () => linia.getAttribute('d');

  await expect(opis.getByRole('heading')).toContainText(`wzrosną ${zapisKrotko(s.wynik.mnoznik, 1)}`);
  await expect(opis.getByRole('row')).toHaveCount(1 + 2);

  const zatrzymaj = opis.getByRole('button', { name: 'Zatrzymaj ruch' });

  if (await jestObok(opis, zatrzymaj)) {
    const przed = await ksztalt();

    await expect.poll(ksztalt).not.toBe(przed);
    await zatrzymaj.click();
  }

  await expect(opis.getByRole('button', { name: 'Pokaż ruch' })).toBeVisible();
  const stoi = await ksztalt();

  await page.evaluate(() => new Promise((dalej) => { requestAnimationFrame(() => requestAnimationFrame(dalej)); }));
  expect(await ksztalt()).toBe(stoi);
  await bezUwag(page, 'wyboczenie ramy');
  expect(await bledyOdstepow(page)).toEqual([]);
  await page.getByRole('button', { name: 'Siły', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Wykresy' })).toBeVisible();
});
