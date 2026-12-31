/** Te same zasady dostępności co na ekranach belki, na każdym ekranie stropu, i droga bez myszy. */
import type { Page } from '@playwright/test';
import { jestObok } from './lista.ts';
import { bezUwag } from './axe.ts';
import { expect, odpowiedz, otworzWidok, test } from './zaplecze.ts';

test.use({ pierwszyRaz: true });

const otworz = async (page: Page) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Strop', exact: true }).click();
  await expect(page.getByRole('group', { name: /^Rzut stropu/ })).toBeVisible();
};

/** Bez myszy: strzałki na rysunku wybierają sztukę, tu od dołu stropu. */
const zaznacz = async (page: Page, nazwa: string) => {
  const rysunek = page.getByRole('group', { name: /^Strop w przestrzeni/ });
  const sztuka = page.getByRole('region', { name: nazwa, exact: true });

  for (let i = 0; i < 4 && !(await jestObok(rysunek, sztuka)); i++) await rysunek.press('ArrowUp');
  await expect(sztuka).toBeVisible();
};

test('rzut i droga siły', async ({ page }) => {
  await otworz(page);
  await bezUwag(page);
  await page.getByRole('button', { name: 'Pokaż drogę siły' }).click();
  await expect(odpowiedz(page)).toHaveText('Cały strop spełnia warunki');
  await bezUwag(page);
});

test('zaznaczony słup, przekazywanie sił i zestawienie', async ({ page }) => {
  await otworz(page);
  await page.getByRole('button', { name: 'Pokaż drogę siły' }).click();
  await expect(odpowiedz(page)).toHaveText('Cały strop spełnia warunki');
  await zaznacz(page, 'Słup 2');
  await bezUwag(page);
  await page.getByRole('button', { name: /^Przekazywanie sił/ }).click();
  await bezUwag(page);
  await otworzWidok(page, 'Obliczenia');
  await bezUwag(page);
});

test('pręty płyty i żebro z siłami ze stropu', async ({ page }) => {
  await otworz(page);
  await otworzWidok(page, '3D');
  await page.getByRole('button', { name: /^Płyta/ }).click();
  await page.getByRole('button', { name: /^Zbrojenie/ }).click();
  await bezUwag(page);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /^Żebro/ }).click();
  await page.getByRole('button', { name: /^Obciążenia/ }).click();
  await bezUwag(page);
});

test('słup z siłami ze stropu', async ({ page }) => {
  await otworz(page);
  await otworzWidok(page, '3D');
  await page.getByRole('button', { name: /^Słup/ }).click();
  await page.getByRole('button', { name: /^Siły/ }).click();
  await bezUwag(page);
});

test('stopa z siłami ze stropu', async ({ page }) => {
  await otworz(page);
  await otworzWidok(page, '3D');
  await page.getByRole('button', { name: /^Słup/ }).click();
  await page.getByRole('button', { name: 'Policz stopę' }).click();
  await page.getByRole('button', { name: /^Siły ze słupa/ }).click();
  await bezUwag(page);
  await page.getByRole('button', { name: /^Siły ze słupa/ }).click();
  await page.getByRole('button', { name: /^Kształt/ }).click();
  await bezUwag(page);
});

test('samą klawiaturą: linia, siła i podparcie', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Telefon nie ma klawiatury.');
  await otworz(page);
  const os = page.getByRole('slider', { name: 'Podciąg A, m' });
  await os.press('ArrowRight');
  await expect(os).toHaveAttribute('aria-valuetext', /6,68|6,67/);
  await otworzWidok(page, '3D');
  const sila = page.getByRole('button', { name: /^Siła 1 kN/ });
  await expect(sila).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sila).toHaveCount(0);
  await page.getByRole('group', { name: /^Strop w przestrzeni/ }).focus();
  await page.keyboard.press('s');
  const przed = await sila.getAttribute('aria-label');
  await sila.press('Shift+ArrowRight');
  expect(await sila.getAttribute('aria-label')).not.toBe(przed);
  await page.keyboard.press('Escape');
  await expect(sila).toHaveCount(0);
  await zaznacz(page, 'Słup 1');
  const podstawa = page.getByRole('combobox', { name: 'podstawa, opiera się na' });
  await expect(podstawa).toHaveText('Stopa 1');
  await podstawa.press('Enter');
  await page.getByRole('option', { name: 'Grunt' }).press('Enter');
  await expect(podstawa).toHaveText('Grunt');
  // Enter otwiera zaznaczony słup, a Esc wraca do stropu.
  await page.getByRole('group', { name: /^Strop w przestrzeni/ }).press('Enter');
  await expect(odpowiedz(page)).toHaveText(/^Słup 1 wytrzyma/);
  await expect(page.getByRole('button', { name: 'Policz stopę' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('group', { name: /^Strop w przestrzeni/ })).toBeVisible();
});
