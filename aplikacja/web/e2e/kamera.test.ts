/** Belki nie da się zgubić. Ruchy są takie jak na nagraniu, na którym znikała, a wynik czytamy z pikseli obrazu. */
import type { Locator, Page } from '@playwright/test';
import { dane, expect, otworzGrupe, otworzWidok, piksele, test, ustoi, zamknijGrupe } from './zaplecze.ts';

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

const zdjecie = async (page: Page): Promise<string> => piksele(page, { scale: 'css', clip: await wolne(page), style: SAM_OBRAZ });

const zmierz = async (page: Page): Promise<Obraz> => policz(page, await zdjecie(page));

function policz(page: Page, png: string): Promise<Obraz> {
  return page.evaluate(async (obraz) => {
    const mapa = await createImageBitmap(await (await fetch(`data:image/png;base64,${obraz}`)).blob());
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
const poRuchu = async (page: Page): Promise<Obraz> => policz(page, await ustoi(page, () => zdjecie(page)));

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

      if (!dotyk) return page.mouse.dblclick(p.x, p.y);

      for (let i = 0; i < 2; i++) await page.touchscreen.tap(p.x, p.y);
    },
  };
}

const kadrStoi = (page: Page, uchwyt: Locator) => ustoi(page, async () => JSON.stringify(await uchwyt.boundingBox()));

async function zObrazemZOtwarcia(page: Page) {
  await page.goto('/');
  const naStarcie = await poRuchu(page);
  cala(naStarcie, 'po otwarciu');

  const g = await gesty(page);

  const przycisk = page.getByRole('button', { name: 'Cała belka' });
  await expect(przycisk).toBeHidden();

  const przyblizObokUchwytuPrzekroju = async () => {
    await g.przybliz([0.7, 0.55], 2);
    await expect(przycisk).toBeVisible();
  };

  return { naStarcie, g, przycisk, przyblizObokUchwytuPrzekroju };
}

test('kółko przybliża i oddala także wtedy, gdy pod kursorem jest uchwyt przekroju', async ({ page }) => {
  test.skip(page.viewportSize()!.width < 768, 'Telefon nie ma kółka.');
  await page.goto('/');

  const przycisk = page.getByRole('button', { name: 'Cała belka' });

  const uchwyt = page.getByRole('slider', { name: 'Miejsce przekroju' });

  await uchwyt.hover();
  for (let i = 0; i < 4; i++) await page.mouse.wheel(0, -120);
  await expect(przycisk).toBeVisible();
  await uchwyt.hover();
  for (let i = 0; i < 8; i++) await page.mouse.wheel(0, 120);
  await expect(przycisk).toBeHidden();
});

test('dwuklik w tło pokazuje całą belkę', async ({ page }) => {
  await page.goto('/');
  const przycisk = page.getByRole('button', { name: 'Cała belka' });
  const uchwyt = page.getByRole('slider', { name: 'Miejsce przekroju' });
  await kadrStoi(page, uchwyt);
  await expect(przycisk).toBeHidden();
  const g = await gesty(page);
  await g.przybliz([0.7, 0.55], 2);
  await expect(przycisk).toBeVisible();
  await g.przesun([0.1, 0.85], [0.95, 0.5]);
  await kadrStoi(page, uchwyt);
  await g.dwaRazy([0.04, 0.9]);
  await expect(przycisk, 'po dwukliku w tło').toBeHidden();
});

test.describe('na narysowanym obrazie', () => {
  test.use({ rysujBryle: true, viewport: { width: 820, height: 560 } });

  test.describe('z bliska, bez dojazdu kamery', () => {
    test.use({ contextOptions: { reducedMotion: 'reduce' } });

    test('przesuwana z bliska belka idzie za ręką', async ({ page }) => {
      const { g, przyblizObokUchwytuPrzekroju } = await zObrazemZOtwarcia(page);
      await przyblizObokUchwytuPrzekroju();

      const zBliska = await poRuchu(page);
      expect.soft(zBliska.naSrodku, 'po przybliżeniu na środku jest belka').toBe(true);

      await g.przesun([0.5, 0.8], [0.5, 0.05], (o) => {
        expect.soft(Math.abs(o.udzial - zBliska.udzial), 'obraz idzie za ręką, a nie dopiero po puszczeniu').toBeGreaterThan(0.1);
      });
    });

    test('przesuwana z bliska belka nie schodzi ze środka, a przycisk oddaje obraz z otwarcia', async ({ page }) => {
      const { naStarcie, g, przycisk, przyblizObokUchwytuPrzekroju } = await zObrazemZOtwarcia(page);
      await przyblizObokUchwytuPrzekroju();
      await g.przesun([0.5, 0.8], [0.5, 0.05]);
      await g.przesun([0.1, 0.85], [0.95, 0.85]);

      expect.soft((await poRuchu(page)).naSrodku, 'przesuwana belka nie schodzi ze środka').toBe(true);

      await przycisk.click();
      await expect(przycisk).toBeHidden();
      expect.soft(await poRuchu(page), 'po przycisku obraz jest taki jak po otwarciu').toEqual(naStarcie);
    });
  });

  test('obracana belka jest cały czas cała, a klawisz 0 oddaje obraz z otwarcia', async ({ page }) => {
    const { naStarcie, g } = await zObrazemZOtwarcia(page);
    await g.obroc([0.05, 0.9], [0.5, 0.2], (o) => cala(o, 'w trakcie obrotu'));

    const obrocona = await poRuchu(page);
    cala(obrocona, 'po obrocie');
    expect.soft(obrocona, 'obrót zmienia obraz').not.toEqual(naStarcie);

    await page.getByRole('group', { name: 'Belka w trzech wymiarach' }).press('0');
    expect.soft(await poRuchu(page), 'klawisz 0 oddaje ujęcie z otwarcia').toEqual(naStarcie);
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
});

test.describe('wolny komputer', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('miejsce na bryle czyta się z kadru, który pasuje już do okna', async ({ page }) => {
    await page.addInitScript(() => {
      const [zwykly, pomiarPlotna, zwloka] = [window.setTimeout, 50, 1500];
      window.setTimeout = ((f: () => void, ms?: number) => zwykly(f, ms === pomiarPlotna ? zwloka : ms)) as typeof window.setTimeout;
    });

    await page.goto('/');
    const uchwyt = page.getByRole('slider', { name: 'Miejsce przekroju' });
    const plotnoNiePasuje = () => page.locator('canvas').first().evaluate((o) => Math.abs(o.clientHeight - o.parentElement!.clientHeight) > 1);
    await expect(uchwyt).toBeVisible();
    await otworzGrupe(page, 'Długość i podpory');
    await dane(page).getByRole('button', { name: 'Dodaj: Podpora' }).click();
    await dane(page).getByRole('button', { name: 'Dodaj: Przegub' }).click();
    await expect(page.getByRole('group', { name: 'Rodzaj przegubu' })).toBeVisible();
    await expect.poll(plotnoNiePasuje).toBe(false);
    await zamknijGrupe(page);
    expect(await plotnoNiePasuje(), 'zaraz po zamknięciu grupy kadr jest jeszcze stary').toBe(true);

    await ustoi(page, async () => (await uchwyt.boundingBox())!.y);
    expect(await plotnoNiePasuje()).toBe(false);
  });
});
