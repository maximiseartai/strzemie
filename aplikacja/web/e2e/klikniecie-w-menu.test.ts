import type { Page } from '@playwright/test';
import { dokonczRuch, expect, menuBelki, nacisnij, pozycjaMenu, srodek, test } from './zaplecze.ts';

const ZAMYKANIE: readonly [jak: string, zamknij: (page: Page) => Promise<void>][] = [
  ['kliknięciem w nowe', async () => undefined],
  ['klawiszem Esc', (page) => page.keyboard.press('Escape')],
];

const RUCH_CZEKA_NA_TEST = ':root { --czas-lista: 60s !important; }';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.addStyleTag({ content: RUCH_CZEKA_NA_TEST });
});

const ruchMenu = (page: Page): Promise<number> => page.getByRole('menu').evaluate((menu) => menu.getAnimations().length);

test('menu jeszcze się otwiera, gdy ktoś naciska pozycję: puszczenie ją otwiera', async ({ page }) => {
  await menuBelki(page).click();
  await expect.poll(() => ruchMenu(page)).toBeGreaterThan(0);
  await nacisnij(page, pozycjaMenu(page, 'Agent'));
  await dokonczRuch(page);
  await page.mouse.up();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Agent jest wyłączony');
});

for (const [jak, zamknij] of ZAMYKANIE) {
  test(`poprzednie menu, zamknięte ${jak}, jeszcze znika: nowe zostaje otwarte i słucha`, async ({ page }) => {
    await page.getByRole('banner').getByRole('button', { name: 'Drukuj' }).click();
    await expect.poll(() => ruchMenu(page)).toBeGreaterThan(0);
    await dokonczRuch(page);
    const przyciskMenu = await srodek(menuBelki(page));
    await zamknij(page);
    await page.mouse.click(...przyciskMenu);
    await pozycjaMenu(page, 'Agent').waitFor();
    await expect(page.locator('[role="menu"]')).toHaveCount(2);
    await dokonczRuch(page);
    await expect(page.locator('[role="menu"]')).toHaveCount(1);
    await expect(page.locator('[role="menu"]:focus-within')).toHaveCount(1);
    await nacisnij(page, pozycjaMenu(page, 'Agent'));
    await page.mouse.up();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Agent jest wyłączony');
  });
}
