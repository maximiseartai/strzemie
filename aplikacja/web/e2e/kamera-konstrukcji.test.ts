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

const Z_BOKU: Miejsce = [0.92, 0.45];

const POD_SPODEM: Miejsce = [0.3, 0.86];

const EKRANY = [
  { karta: 'Rama', calosc: 'Cała konstrukcja', obokUchwytow: Z_BOKU },
  { karta: 'Słup', calosc: 'Cały słup', obokUchwytow: Z_BOKU },
  { karta: 'Stopa', calosc: 'Cała stopa', obokUchwytow: Z_BOKU },
  { karta: 'Płyta', calosc: 'Cała płyta', obokUchwytow: POD_SPODEM },
  { karta: 'Strop', calosc: 'Cały strop', obokUchwytow: Z_BOKU },
] as const;

const azymut = (kamera: string): number => (JSON.parse(kamera) as { az: number }).az;

async function zWzorem(page: Page, { karta, calosc }: (typeof EKRANY)[number]) {
  await page.goto('/');
  await page.getByRole('button', { name: karta, exact: true }).click();

  if (karta === 'Strop') await otworzWidok(page, '3D');
  const rysunek = page.locator('[data-kamera]');
  const obraz = async () => (await rysunek.getAttribute('data-kamera'))!;
  await expect(rysunek).toBeVisible();
  await page.keyboard.press('0');

  return { obraz, wzor: await ustoi(page, obraz), przycisk: page.getByRole('button', { name: calosc }), ...(await reka(page, rysunek)) };
}

for (const ekran of EKRANY) {
  test(`${ekran.karta}: z bliska wraca się jednym ruchem, przyciskiem albo klawiszem`, async ({ page }) => {
    const { przycisk, przybliz } = await zWzorem(page, ekran);
    await przybliz(PUSTY_ROG);
    await expect(przycisk).toBeVisible();
    await przycisk.click();
    await expect(przycisk).toBeHidden();
    await przybliz(PUSTY_ROG);
    await expect(przycisk).toBeVisible();
    await page.keyboard.press('0');
    await expect(przycisk, 'klawisz działa także wtedy, gdy ta strona jest już wybrana').toBeHidden();
  });

  test(`${ekran.karta}: po obrocie i przybliżeniu 0 daje ten sam obraz co na początku`, async ({ page }) => {
    const { obraz, wzor, przycisk, przybliz, obroc } = await zWzorem(page, ekran);
    await obroc(ekran.obokUchwytow, [0.6, 0.4]);
    await expect.poll(async () => azymut(await obraz()), 'ręka obróciła obraz, a nie chwyciła siły ani węzła').not.toBeCloseTo(azymut(wzor), 2);
    await przybliz(PUSTY_ROG);
    await expect(przycisk).toBeVisible();
    await page.keyboard.press('0');
    await expect(przycisk).toBeHidden();
    const [po, przed] = [JSON.parse(await ustoi(page, obraz)), JSON.parse(wzor)] as Record<string, number>[];

    for (const k of ['s', 'cx', 'cy', 'el']) expect(po![k], k).toBeCloseTo(przed![k]!, 3);
  });
}

const DO_CHWYCENIA = [
  { karta: 'Rama', calosc: 'Cała konstrukcja', uchwyt: null, punkt: { x: 0, y: 4, z: 0 } },
  { karta: 'Ściana', calosc: 'Cała ściana', uchwyt: null, punkt: { x: 2.7, y: 1.5, z: 0 } },
  { karta: 'Słup', calosc: 'Cały słup', uchwyt: '[data-uchwyt]', punkt: null },
  { karta: 'Stopa', calosc: 'Cała stopa', uchwyt: '[data-uchwyt]', punkt: null },
  { karta: 'Strop', calosc: 'Cały strop', uchwyt: '[data-chwyt]', punkt: null },
] as const;

for (const { karta, calosc, uchwyt, punkt } of DO_CHWYCENIA) {
  test(`${karta}: dopóki obraz wraca do całości, ręka chwyta obraz, a nie rzecz, która pod nią przelatuje`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'Palec idzie tą samą drogą co mysz.');
    await page.goto('/');
    await page.getByRole('button', { name: karta, exact: true }).click();

    if (karta === 'Strop') await otworzWidok(page, '3D');
    const rysunek = page.locator('[data-kamera]');
    const obraz = async () => (await rysunek.getAttribute('data-kamera'))!;
    const przed = azymut(await ustoi(page, obraz));
    const { przybliz } = await reka(page, rysunek);

    await expect(page.getByRole('button', { name: /^Cofnij/ })).toBeDisabled();
    await przybliz(PUSTY_ROG);
    await expect(page.getByRole('button', { name: calosc })).toBeVisible();
    await ustoi(page, obraz);

    await rysunek.evaluate((el, { nazwa, selektor, p }) => {
      const cel = selektor === null ? el : el.querySelector(selektor)!;
      const r = cel.getBoundingClientRect();
      const k = JSON.parse(el.getAttribute('data-kamera')!) as Record<'az' | 'el' | 's' | 'cx' | 'cy', number>;

      const [x, y] = p === null ? [r.x + r.width / 2, r.y + r.height / 2] : [
        r.x + k.cx + k.s * (Math.cos(k.az) * p.x - Math.sin(k.az) * p.z),
        r.y + k.cy - k.s * (Math.cos(k.el) * p.y - Math.sin(k.el) * (Math.sin(k.az) * p.x + Math.cos(k.az) * p.z)),
      ];

      const wskaznik = (typ: string, dx: number) => cel.dispatchEvent(new PointerEvent(typ, { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse', isPrimary: true, button: typ === 'pointermove' ? -1 : 0, buttons: typ === 'pointerup' ? 0 : 1, clientX: x + dx, clientY: y }));

      [...el.querySelectorAll('button')].find((b) => b.textContent === nazwa)!.click();
      wskaznik('pointerdown', 0);

      for (let i = 1; i <= 6; i++) wskaznik('pointermove', 20 * i);

      wskaznik('pointerup', 120);
    }, { nazwa: calosc, selektor: uchwyt, p: punkt });

    await ustoi(page, obraz);
    expect(azymut(await obraz())).not.toBeCloseTo(przed, 2);
    await expect(page.getByRole('button', { name: /^Cofnij/ }), 'konstrukcja jest nietknięta').toBeDisabled();
  });
}

test('Belka: dopóki obraz wraca do całości, ręka chwyta obraz, a nie obciążenie, które pod nią przelatuje', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Palec idzie tą samą drogą co mysz.');
  await page.goto('/');
  await page.getByRole('button', { name: 'Belka', exact: true }).click();
  await page.getByRole('banner').getByRole('button', { name: 'Widok', exact: true }).click();

  const zUkosa = page.getByRole('group', { name: 'Patrz' }).getByRole('button', { name: 'Z ukosa' });
  const etykieta = page.getByRole('slider', { name: /położenie$/ }).first();

  const srodek = () => etykieta.evaluate((el) => {
    const r = el.getBoundingClientRect();

    return [r.x + r.width / 2, r.y + r.height / 2].map(Math.round).join();
  });


  await page.keyboard.press('0');
  await expect(zUkosa).toHaveAttribute('aria-pressed', 'true');

  const [x, y] = (await ustoi(page, srodek)).split(',').map(Number) as [number, number];

  await page.mouse.move(x, y);

  for (let i = 0; i < 6; i++) await page.mouse.wheel(0, -120);

  await expect(page.getByRole('button', { name: 'Cała belka' })).toBeVisible();
  await ustoi(page, srodek);
  await expect(page.getByRole('button', { name: /^Cofnij/ })).toBeDisabled();

  await etykieta.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const obraz = document.querySelector('canvas')!;
    const wskaznik = (typ: string, dx: number) => obraz.dispatchEvent(new PointerEvent(typ, { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse', isPrimary: true, button: typ === 'pointermove' ? -1 : 0, buttons: typ === 'pointerup' ? 0 : 1, clientX: r.x + r.width / 2 + dx, clientY: r.y + r.height / 2 }));

    [...document.querySelectorAll('button')].find((b) => b.textContent === 'Cała belka')!.click();
    wskaznik('pointerdown', 0);

    for (let i = 1; i <= 6; i++) wskaznik('pointermove', 20 * i);

    wskaznik('pointerup', 120);
  });

  await expect(zUkosa).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByRole('button', { name: /^Cofnij/ }), 'belka jest nietknięta').toBeDisabled();
});
