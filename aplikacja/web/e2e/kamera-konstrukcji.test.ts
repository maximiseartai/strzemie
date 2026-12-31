import type { Locator, Page } from '@playwright/test';
import { expect, otworzWidok, test, ustoi } from './zaplecze.ts';

test.use({ pierwszyRaz: true });

type Miejsce = readonly [x: number, y: number];

const PUSTY_ROG: Miejsce = [0.32, 0.12];

async function reka(page: Page, rysunek: Locator) {
  const r = (await rysunek.boundingBox())!;
  const px = ([x, y]: Miejsce) => ({ x: r.x + x * r.width, y: r.y + y * r.height });
  const dotyk = await page.evaluate(() => matchMedia('(pointer: coarse)').matches);
  const cdp = dotyk ? await page.context().newCDPSession(page) : null;

  const palce = async (tory: readonly (readonly [Miejsce, Miejsce])[]) => {
    const punkty = (u: number) => tory.map(([a, b], id) => ({ ...px([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]), id }));
    await cdp!.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: punkty(0) });

    for (let i = 1; i <= 6; i++) await cdp!.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: punkty(i / 6) });
    await cdp!.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };

  return {
    async przybliz([x, y]: Miejsce) {
      if (dotyk) return palce([[[x, y], [x, y - 0.06]], [[x, y + 0.05], [x, y + 0.4]]]);
      const p = px([x, y]);
      await page.mouse.move(p.x, p.y);

      for (let i = 0; i < 6; i++) await page.mouse.wheel(0, -120);
    },
    async obroc(od: Miejsce, dokad: Miejsce) {
      if (dotyk) return palce([[od, dokad]]);
      const [a, b] = [px(od), px(dokad)];
      await page.mouse.move(a.x, a.y);
      await page.mouse.down();
      await page.mouse.move(b.x, b.y, { steps: 6 });
      await page.mouse.up();
    },
  };
}

const EKRANY = [
  { karta: 'Rama', calosc: 'Cała konstrukcja' }, { karta: 'Słup', calosc: 'Cały słup' }, { karta: 'Stopa', calosc: 'Cała stopa' }, { karta: 'Płyta', calosc: 'Cała płyta' }, { karta: 'Strop', calosc: 'Cały strop' },
] as const;

for (const { karta, calosc } of EKRANY) {
  test(`${karta}: z bliska da się wrócić jednym ruchem, a 0 daje ten sam obraz`, async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: karta, exact: true }).click();

    if (karta === 'Strop') await otworzWidok(page, '3D');
    const rysunek = page.locator('[data-kamera]');
    const obraz = async () => (await rysunek.getAttribute('data-kamera'))!;
    const przycisk = page.getByRole('button', { name: calosc });
    await expect(rysunek).toBeVisible();
    await page.keyboard.press('0');
    const wzor = await ustoi(page, obraz);
    const { przybliz, obroc } = await reka(page, rysunek);
    await przybliz(PUSTY_ROG);
    await expect(przycisk).toBeVisible();
    await przycisk.click();
    await expect(przycisk).toBeHidden();
    await obroc([0.3, 0.86], [0.6, 0.8]);
    await przybliz(PUSTY_ROG);
    await expect(przycisk).toBeVisible();
    await page.keyboard.press('0');
    await expect(przycisk).toBeHidden();
    const [po, przed] = [JSON.parse(await ustoi(page, obraz)), JSON.parse(wzor)] as Record<string, number>[];

    for (const k of ['s', 'cx', 'cy', 'el']) expect(po![k], k).toBeCloseTo(przed![k]!, 3);
  });
}
