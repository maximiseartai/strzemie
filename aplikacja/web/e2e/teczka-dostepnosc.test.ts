/** Te same zasady dostępności co na ekranach belki, na każdym ekranie stropu, i droga bez myszy. */
import { AxeBuilder } from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, odpowiedz, otworzWidok, test } from './zaplecze.ts';

test.use({ pierwszyRaz: true });

async function bezUwag(page: Page): Promise<void> {
  // Kontrast liczy się dopiero wtedy, gdy nic się nie przenika.
  await page.waitForTimeout(400);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect.soft(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(' ')} | ${n.any[0]?.message ?? v.help}`))).toEqual([]);
}
const otworz = async (page: Page) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Strop', exact: true }).click();
  await expect(page.getByRole('group', { name: /^Rzut stropu/ })).toBeVisible();
};

/** Bez myszy: strzałki na rysunku wybierają sztukę, tu od dołu stropu. */
const zaznacz = async (page: Page, nazwa: string) => {
  const rysunek = page.getByRole('group', { name: /^Strop w przestrzeni/ });
  for (let i = 0; i < 4 && !(await page.getByRole('region', { name: nazwa, exact: true }).isVisible()); i++) await rysunek.press('ArrowUp');
  await expect(page.getByRole('region', { name: nazwa, exact: true })).toBeVisible();
};

test('rzut, droga siły, zaznaczony słup, przekazywanie sił i zestawienie', async ({ page }) => {
  await otworz(page);
  await bezUwag(page);
  await page.getByRole('button', { name: 'Pokaż drogę siły' }).click();
  await expect(odpowiedz(page)).toHaveText('Cały strop spełnia warunki');
  await bezUwag(page);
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

test('słup i stopa z siłami ze stropu', async ({ page }) => {
  await otworz(page);
  await otworzWidok(page, '3D');
  await page.getByRole('button', { name: /^Słup/ }).click();
  await page.getByRole('button', { name: /^Siły/ }).click();
  await bezUwag(page);
  await page.getByRole('button', { name: /^Siły/ }).click();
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
