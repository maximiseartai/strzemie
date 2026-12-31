import type { Page } from '@playwright/test';
import { bezUwag } from './axe.ts';
import { bledyOdstepow } from './odstepy-ekranu.ts';
import { expect, odpowiedz, przeciagnij, test, zMenu } from './zaplecze.ts';

const wybierz = async (page: Page, lista: string, opcja: string | RegExp): Promise<void> => {
  await page.getByRole('combobox', { name: lista, exact: true }).click();
  await page.getByRole('option', { name: opcja }).click();
  await expect(page.getByRole('listbox')).toHaveCount(0);
};

const krok = (page: Page, id: string) => page.locator(`[data-krok-metody="${id}"]`);

const rozwin = (page: Page, id: string): Promise<void> => krok(page, id).locator('h3 button').click();

async function otworz(page: Page): Promise<void> {
  await page.goto('/');
  await zMenu(page, 'Mechanika budowli');
  await wybierz(page, 'Metoda', 'Układ tarcz');
  await expect(odpowiedz(page)).toHaveText('Układ jest geometrycznie niezmienny');
}

test('układ tarcz: dowód niezmienności, równania, siły w więzach i siła przesunięta ręką', async ({ page }) => {
  await otworz(page);
  await rozwin(page, 'niezmiennoscTarcz');
  await expect(krok(page, 'niezmiennoscTarcz')).toContainText('Przeguby A, D i E nie leżą na jednej prostej.');
  await expect(krok(page, 'niezmiennoscTarcz')).toContainText('Wszystko trzyma się podłoża');
  await rozwin(page, 'rownaniaTarcz');
  await expect(krok(page, 'rownaniaTarcz').getByRole('region', { name: 'Tarcza III' })).toBeVisible();
  await rozwin(page, 'silyTarcz');
  const reakcjaA = krok(page, 'silyTarcz').getByRole('table').first().getByRole('row', { name: /^A/ });
  await expect(reakcjaA).toContainText('10 w górę');
  await rozwin(page, 'zestawienieTarcz');
  await expect(page.getByRole('group', { name: 'Rysunek zestawieniowy z reakcjami i siłami w prętach' })).toBeVisible();
  await bezUwag(page, 'układ tarcz ze wszystkimi krokami');

  const zPrzodu = await reakcjaA.innerText();
  await przeciagnij(page, page.getByRole('group', { name: 'Układ 3 tarcz z obciążeniem' }).locator('[data-uchwyt]').first(), 40, 0);
  await expect(reakcjaA).not.toHaveText(zPrzodu);
});

test('układ tarcz: obciążenie ciągłe i moment dokłada się przyciskiem, a przy złych wymiarach więzi nie wystarczą', async ({ page }) => {
  await otworz(page);
  await page.getByRole('button', { name: 'Ciągłe', exact: true }).click();
  await page.getByRole('button', { name: 'Moment', exact: true }).click();
  await expect(page.getByRole('button', { name: /^Obciążenie ciągłe 3/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Moment 4/ })).toBeVisible();

  await wybierz(page, 'Schemat', /^Schemat 12,/);
  await page.getByRole('button', { name: /^Wymiary w pionie/ }).click();
  await rozwin(page, 'niezmiennoscTarcz');
  await expect(krok(page, 'niezmiennoscTarcz')).toContainText('przegub fikcyjny');
});

for (const czesc of [0, 1]) {
  test(`napisy w szesnastu schematach nie leżą na sobie, część ${czesc + 1}`, async ({ page }) => {
    await otworz(page);

    for (let nr = 1 + 8 * czesc; nr <= 8 + 8 * czesc; nr++) {
      await wybierz(page, 'Schemat', new RegExp(`^Schemat ${nr},`));
      const zestawienie = krok(page, 'zestawienieTarcz').locator('h3 button');

      if ((await zestawienie.getAttribute('aria-expanded')) !== 'true') await zestawienie.click();

      await expect(odpowiedz(page), `schemat ${nr}`).toHaveText('Układ jest geometrycznie niezmienny');
      await expect.poll(() => bledyOdstepow(page), `schemat ${nr}`).toEqual([]);
    }
  });
}
