/** Belki nie da się zgubić. Ruchy są takie jak na nagraniu, na którym znikała, a wynik czytamy z pikseli obrazu. */
import type { Page } from '@playwright/test';
import { expect, otworzWidok, test } from './zaplecze.ts';

interface Obraz {
  /** Część obrazu zajęta przez beton, obciążenia i podpory. */
  udzial: number;
  /** Najmniejsza odległość belki od krawędzi obrazu, px. */
  odKrawedzi: number;
  /** Większy z wymiarów belki jako część wymiaru obrazu. */
  rozmiar: number;
  /** Środek belki w pionie jako część wysokości obrazu. */
  wPionie: number;
  /** Czy belka jest na środku obrazu. */
  naSrodku: boolean;
}

/** Część obrazu, której nie zasłaniają paski. Tylko ją widać i tylko w niej da się chwycić belkę. */
async function wolne(page: Page): Promise<{ x: number; y: number; width: number; height: number }> {
  const obraz = page.locator('canvas').first();
  // Płótno dostaje wymiary dopiero razem z pierwszą klatką.
  await expect.poll(async () => (await obraz.boundingBox())?.width ?? 0).toBeGreaterThan(page.viewportSize()!.width / 3);
  const r = (await obraz.boundingBox())!;
  const lewy = page.viewportSize()!.width < 768 ? null : await page.locator('#lewy-pasek').boundingBox();
  const lewo = lewy ? Math.max(lewy.x + lewy.width - r.x, 0) : 0;
  return { x: r.x + lewo, y: r.y, width: r.width - lewo, height: r.height };
}

/** Zostawia sam obraz 3D, bo legenda i podpisy mają te same kolory co belka. */
const SAM_OBRAZ = 'body * { visibility: hidden } canvas { visibility: visible !important }';

async function zmierz(page: Page): Promise<Obraz> {
  const clip = await wolne(page);
  const styl = await page.addStyleTag({ content: SAM_OBRAZ });
  const png = (await page.screenshot({ scale: 'css', clip })).toString('base64');
  await styl.evaluate((e) => (e as Element).remove());
  return page.evaluate(async (dane) => {
    const mapa = await createImageBitmap(await (await fetch(`data:image/png;base64,${dane}`)).blob());
    const { width: w, height: h } = mapa;
    const k = new OffscreenCanvas(w, h).getContext('2d')!;
    k.drawImage(mapa, 0, 0);
    const { data } = k.getImageData(0, 0, w, h);
    let [ile, x0, x1, y0, y1, blisko] = [0, w, -1, h, -1, 0];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const [r, g, b] = [data[4 * (y * w + x)]!, data[4 * (y * w + x) + 1]!, data[4 * (y * w + x) + 2]!];
      // Beton jest zielononiebieski, obciążenia i podpory różowe. Tło i cień są szare.
      if (Math.max(r, g, b) - Math.min(r, g, b) < 35) continue;
      ile++;
      [x0, x1, y0, y1] = [Math.min(x0, x), Math.max(x1, x), Math.min(y0, y), Math.max(y1, y)];
      if (Math.abs(x - w / 2) < w / 8 && Math.abs(y - h / 2) < h / 8) blisko++;
    }
    return {
      udzial: ile / (w * h), odKrawedzi: ile === 0 ? -1 : Math.min(x0, w - 1 - x1, y0, h - 1 - y1),
      rozmiar: Math.max((x1 - x0) / w, (y1 - y0) / h), wPionie: (y0 + y1) / 2 / h, naSrodku: blisko > (w * h) / 1000,
    };
  }, png);
}

/** Czeka, aż obraz stanie, i dopiero go mierzy. */
async function poRuchu(page: Page): Promise<Obraz> {
  let ostatni = await zmierz(page);
  await expect.poll(async () => {
    const teraz = await zmierz(page);
    const stoi = JSON.stringify(teraz) === JSON.stringify(ostatni);
    ostatni = teraz;
    return stoi;
  }).toBe(true);
  return ostatni;
}

function cala(o: Obraz, kiedy: string): void {
  expect.soft(o.odKrawedzi, `${kiedy}: belka cała w obrazie`).toBeGreaterThan(1);
  expect.soft(o.rozmiar, `${kiedy}: belka nie jest malutka`).toBeGreaterThan(0.4);
}

type Miejsce = readonly [x: number, y: number];

/** Gesty w ułamkach obrazu. Na telefonie palcami, na komputerze myszą. */
async function gesty(page: Page) {
  const r = await wolne(page);
  const px = ([x, y]: Miejsce) => ({ x: r.x + x * r.width, y: r.y + y * r.height });
  const dotyk = await page.evaluate(() => matchMedia('(pointer: coarse)').matches);
  const cdp = dotyk ? await page.context().newCDPSession(page) : null;
  const KROKOW = 8;
  const miedzy = (a: Miejsce, b: Miejsce, u: number): Miejsce => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
  const palce = async (tory: readonly (readonly [od: Miejsce, do_: Miejsce])[], wTrakcie?: (o: Obraz) => void) => {
    const punkty = (u: number) => tory.map(([a, b], id) => ({ ...px(miedzy(a, b, u)), id }));
    await cdp!.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: punkty(0) });
    for (let i = 1; i <= KROKOW; i++) await cdp!.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: punkty(i / KROKOW) });
    wTrakcie?.(await zmierz(page));
    await cdp!.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const mysz = async (przycisk: 'left' | 'right' | 'middle', od: Miejsce, do_: Miejsce, wTrakcie?: (o: Obraz) => void) => {
    const [a, b] = [px(od), px(do_)];
    await page.mouse.move(a.x, a.y);
    await page.mouse.down({ button: przycisk });
    await page.mouse.move(b.x, b.y, { steps: KROKOW });
    wTrakcie?.(await zmierz(page));
    await page.mouse.up({ button: przycisk });
  };
  return {
    obroc: (od: Miejsce, do_: Miejsce, wTrakcie?: (o: Obraz) => void) => (dotyk ? palce([[od, do_]], wTrakcie) : mysz('left', od, do_, wTrakcie)),
    przesun: (od: Miejsce, do_: Miejsce, wTrakcie?: (o: Obraz) => void) => {
      const obok = ([x, y]: Miejsce): Miejsce => [x + 0.15, y];
      return dotyk ? palce([[od, do_], [obok(od), obok(do_)]], wTrakcie) : mysz('right', od, do_, wTrakcie);
    },
    /** Dodatnie przybliża. */
    przybliz: async (gdzie: Miejsce, razy: number) => {
      for (let i = 0; i < Math.abs(razy); i++) {
        if (dotyk) {
          const [wasko, szeroko] = [0.1, 0.28].map((d) => [[gdzie[0], gdzie[1] - d / 2], [gdzie[0], gdzie[1] + d / 2]] as const) as [readonly [Miejsce, Miejsce], readonly [Miejsce, Miejsce]];
          const [od, do_] = razy > 0 ? [wasko, szeroko] : [szeroko, wasko];
          await palce([[od[0], do_[0]], [od[1], do_[1]]]);
        } else {
          const p = px(gdzie);
          await page.mouse.move(p.x, p.y);
          for (let k = 0; k < 4; k++) await page.mouse.wheel(0, razy > 0 ? -120 : 120);
        }
      }
    },
    dwaRazy: async (gdzie: Miejsce) => {
      const p = px(gdzie);
      for (let i = 0; i < 2; i++) await (dotyk ? page.touchscreen.tap(p.x, p.y) : page.mouse.click(p.x, p.y));
    },
  };
}

test('belka zostaje cała w obrazie po obrotach, przesunięciach i oddaleniach', async ({ page }) => {
  await page.goto('/');
  cala(await poRuchu(page), 'po otwarciu');
  const g = await gesty(page);
  // Ujęcie po ujęciu to, co na nagraniu gubiło belkę: przybliżenie w pustym rogu, oddalenie w drugim, potem obroty i przesunięcia.
  await g.przybliz([0.1, 0.15], 2);
  const blisko = await poRuchu(page);
  expect.soft(blisko.naSrodku, 'po przybliżeniu w pustym rogu na środku jest belka').toBe(true);
  await g.przybliz([0.88, 0.6], -3);
  cala(await poRuchu(page), 'po oddaleniu w innym miejscu');
  await g.obroc([0.05, 0.9], [0.5, 0.85], (o) => cala(o, 'w trakcie obrotu'));
  cala(await poRuchu(page), 'po obrocie w prawo');
  await g.obroc([0.1, 0.9], [0.12, 0.2], (o) => cala(o, 'w trakcie obrotu od dołu'));
  cala(await poRuchu(page), 'po obrocie od dołu');
  await g.przesun([0.05, 0.9], [0.8, 0.95], (o) => cala(o, 'w trakcie przesuwania w bok'));
  cala(await poRuchu(page), 'po przesunięciu w bok');
  await g.przesun([0.1, 0.9], [0.1, 0.1], (o) => cala(o, 'w trakcie przesuwania w górę'));
  cala(await poRuchu(page), 'po przesunięciu w górę');
  await g.obroc([0.8, 0.88], [0.1, 0.92]);
  cala(await poRuchu(page), 'po obrocie z rozpędem');
  await g.przybliz([0.5, 0.5], -4);
  cala(await poRuchu(page), 'po oddalaniu do oporu');
});

test('z bliska da się oglądać i przesuwać tylko belkę, a jeden krok pokazuje ją znowu całą', async ({ page }) => {
  await page.goto('/');
  await poRuchu(page);
  const g = await gesty(page);
  const przycisk = page.getByRole('button', { name: 'Cała belka' });
  await expect(przycisk).toBeHidden();
  const przyblizona = async (kiedy: string) => {
    // Obok uchwytu przekroju, bo dotknięcie go otwiera panel.
    await g.przybliz([0.7, 0.55], 2);
    await expect(przycisk, kiedy).toBeVisible();
    expect(await zmierz(page), kiedy).toMatchObject({ naSrodku: true });
  };
  await przyblizona('pierwsze przybliżenie');
  for (const [od, do_] of [[[0.5, 0.8], [0.5, 0.05]], [[0.8, 0.85], [0.05, 0.85]], [[0.1, 0.85], [0.95, 0.85]]] as const) {
    await g.przesun(od, do_);
    await g.przesun(od, do_);
    expect.soft((await poRuchu(page)).naSrodku, 'przesuwana belka nie schodzi ze środka').toBe(true);
  }
  await przycisk.click();
  await expect(przycisk).toBeHidden();
  cala(await poRuchu(page), 'po przycisku');

  await przyblizona('przed dwuklikiem');
  // Obok belki, czyli w lewym dolnym rogu, zostaje tło.
  await g.przesun([0.1, 0.85], [0.95, 0.5]);
  await poRuchu(page);
  await g.dwaRazy([0.04, 0.9]);
  await expect(przycisk).toBeHidden();
  cala(await poRuchu(page), 'po dwukliku w tło');

  await przyblizona('przed klawiszem');
  await page.getByRole('group', { name: 'Belka w trzech wymiarach' }).press('0');
  await expect(przycisk).toBeHidden();
  cala(await poRuchu(page), 'po klawiszu 0');
});

test('kółko przybliża i oddala także wtedy, gdy pod kursorem jest uchwyt przekroju', async ({ page }) => {
  test.skip(page.viewportSize()!.width < 768, 'Telefon nie ma kółka.');
  await page.goto('/');
  await poRuchu(page);
  const przycisk = page.getByRole('button', { name: 'Cała belka' });
  await page.getByRole('slider', { name: 'Miejsce przekroju' }).hover();
  for (let i = 0; i < 4; i++) await page.mouse.wheel(0, -120);
  await expect(przycisk).toBeVisible();
  await poRuchu(page);
  await page.getByRole('slider', { name: 'Miejsce przekroju' }).hover();
  for (let i = 0; i < 8; i++) await page.mouse.wheel(0, 120);
  await expect(przycisk).toBeHidden();
  cala(await poRuchu(page), 'po oddaleniu nad uchwytem');
});

test('w wysokim oknie belka stoi w połowie wolnego miejsca, a panel zostawia ją całą', async ({ page }) => {
  test.skip(page.viewportSize()!.width < 768, 'Na telefonie bryła nie ma wysokiego okna.');
  await page.setViewportSize({ width: 980, height: 1000 });
  await page.goto('/');
  const o = await poRuchu(page);
  cala(o, 'w wysokim oknie');
  expect(Math.abs(o.wPionie - 0.5)).toBeLessThan(0.08);
  await page.setViewportSize({ width: 1440, height: 1000 });
  cala(await poRuchu(page), 'po poszerzeniu okna');
  await otworzWidok(page, 'Próba');
  await expect(page.getByRole('slider', { name: 'Obciążenie' })).toBeVisible();
  cala(await poRuchu(page), 'w próbie');
});
