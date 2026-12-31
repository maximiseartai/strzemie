import type { Page } from '@playwright/test';
import { naEkranie, rysunek } from './rysownik.ts';
import { expect, otworzWidok, test, ustoi } from './zaplecze.ts';

test.use({ pierwszyRaz: true });

const kamera = async (page: Page) => (await page.locator('[data-kamera]').getAttribute('data-kamera'))!;

const zGory = 157;

const katy = async (page: Page) => {
  const { az, el } = JSON.parse(await kamera(page)) as { az: number; el: number };

  return [Math.round(az * 100), Math.round(el * 100)];
};

const wzniesienie = async (page: Page) => (await katy(page))[1];

const znacznik = (page: Page) => page.locator('[data-znacznik-osi]');

test('na płaskiej kartce metry stoją na obu osiach', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Narysuj sam', exact: true }).click();
  await ustoi(page, () => kamera(page));

  for (const metry of ['2', '4']) await expect(page.locator('[data-siatka] text').filter({ hasText: new RegExp(`^${metry}$`) }), `${metry} m w prawo i w górę`).toHaveCount(2);
});

test('siatka stoi przy pustej kartce, klawisz A i przełącznik ją gaszą, a wybór i rozstaw zostają po odświeżeniu', async ({ page, isMobile }) => {
  const siatka = page.locator('[data-siatka]');

  await page.goto('/');
  await page.getByRole('button', { name: 'Rama', exact: true }).click();
  await expect(rysunek(page)).toBeVisible();
  await expect(siatka).toHaveCount(0);
  await page.keyboard.press('a');
  await expect(siatka).toHaveCount(1);
  await page.reload();
  await expect(siatka).toHaveCount(1);
  await page.getByRole('banner').getByRole('button', { name: 'Widok', exact: true }).click();

  const przelacznik = page.getByRole('checkbox', { name: 'Siatka' });
  const rozstaw = page.getByRole('textbox', { name: 'Rozstaw, m' });

  await expect(przelacznik).toBeChecked();
  await rozstaw.fill('0,6');
  await rozstaw.press('Enter');
  await expect.poll(async () => {
    const metry = (await siatka.locator('text').allTextContents()).filter((t) => t !== 'm').map((t) => Number(t.replace('−', '-').replace(',', '.')));

    return metry.some((v) => v !== 0) && metry.every((v) => Math.abs(v / 0.6 - Math.round(v / 0.6)) < 1e-6);
  }, 'liczby stoją co wielokrotność 0,6 m').toBe(true);
  await page.getByRole('button', { name: 'Dobieraj do przybliżenia' }).click();
  await expect(rozstaw).not.toHaveValue('0,6');

  if (isMobile) await przelacznik.locator('..').tap();
  else await przelacznik.locator('..').click();

  await expect(siatka).toHaveCount(0);
  await page.reload();
  await expect(rysunek(page)).toBeVisible();
  await expect(siatka).toHaveCount(0);
});

for (const karta of ['Narysuj sam', 'Słup', 'Stopa', 'Płyta', 'Strop'] as const) {
  test(`${karta}: znacznik osi mówi, skąd się patrzy, i ustawia widok`, async ({ page, isMobile }) => {
    await page.goto('/');
    await page.getByRole('button', { name: karta, exact: true }).click();

    if (karta === 'Strop') await otworzWidok(page, '3D');

    await expect(znacznik(page)).toBeVisible();

    if (isMobile) {
      await page.getByRole('button', { name: 'Skąd patrzysz' }).tap();
      await page.getByRole('menuitem', { name: 'Z góry' }).tap();
      await expect.poll(() => wzniesienie(page)).toBe(zGory);

      return;
    }

    const strona = (nazwa: string) => znacznik(page).getByRole('button', { name: nazwa });

    await strona('Z góry').click();
    await expect(strona('Z góry')).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => wzniesienie(page)).toBe(zGory);
    await strona('Z góry').click();
    await expect(strona('Z ukosa')).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(async () => (await katy(page))[1]).toBeLessThan(45);
    const r = (await znacznik(page).boundingBox())!;

    const przedObrotem = await katy(page);

    await page.mouse.move(r.x + 40, r.y + r.height - 16);
    await page.mouse.down();
    await page.mouse.move(r.x + 160, r.y + r.height - 30, { steps: 6 });
    await page.mouse.up();
    await expect(strona('Z ukosa')).toHaveAttribute('aria-pressed', 'false');
    await expect.poll(() => katy(page)).not.toEqual(przedObrotem);
  });
}

test('obrót znacznikiem nie odkłada pióra, a znacznik pokazuje płaszczyznę, w której się rysuje', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Palcem obraca się dwoma palcami albo z menu znacznika.');
  await page.goto('/');
  await page.getByRole('button', { name: 'Narysuj sam' }).click();
  await expect(znacznik(page).locator('[data-rysowana]')).toHaveAttribute('data-sciana', 'bok');
  await page.mouse.click(...(await naEkranie(page, { x: 1, y: 0, z: 0 })));
  await znacznik(page).getByRole('button', { name: 'Z ukosa' }).click();
  await ustoi(page, () => kamera(page));
  await expect(page.getByText(/^Wskaż jego koniec/)).toBeVisible();
  await page.mouse.move(...(await naEkranie(page, { x: 1, y: 3, z: 0 })), { steps: 4 });
  await expect(rysunek(page).locator('[data-dymek]')).toHaveText('3\u202fm, w górę');
  await page.mouse.click(...(await naEkranie(page, { x: 1, y: 3, z: 0 })));
  await expect(rysunek(page)).toHaveAttribute('aria-label', /prętów: 1/);
});

test('liczba przesunięta pod znacznik zostaje na wierzchu, a znacznik znika i wraca z całym obrazem', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Przesuwa prawy przycisk myszy.');
  await page.goto('/');
  await page.getByRole('button', { name: 'Ściana', exact: true }).click();

  const reakcja = page.locator('[data-podpora="P1"] text');
  await expect(reakcja).toBeVisible();
  await ustoi(page, () => kamera(page));
  await expect(znacznik(page)).toBeVisible();

  const srodek = async (co: typeof reakcja) => {
    const { x, y, width, height } = (await co.boundingBox())!;

    return [x + width / 2, y + height / 2] as const;
  };

  await page.mouse.move(...(await srodek(reakcja)));

  for (let i = 0; i < 4; i++) await page.mouse.wheel(0, -120);
  await ustoi(page, () => kamera(page));
  await page.mouse.move(...(await srodek(reakcja)));
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(...(await srodek(znacznik(page))), { steps: 8 });
  await ustoi(page, () => kamera(page));
  await page.mouse.up({ button: 'right' });
  await page.mouse.move(...(await srodek(page.locator('[data-rysunek]'))));
  await expect(znacznik(page)).toBeHidden();
  await expect(reakcja).toBeVisible();
  await page.keyboard.press('0');
  await expect(znacznik(page)).toBeVisible();
});
