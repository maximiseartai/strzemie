import type { Page } from '@playwright/test';
import { ile } from './lista.ts';
import { podglad, wystajace } from './papier.ts';
import { doDruku, expect, odpowiedz, test } from './zaplecze.ts';

test.use({ pierwszyRaz: true });

const ILE_RAZY_WOLNIEJ = 5;

const CZESTO = { intervals: [100] };

interface Wydruk {
  readonly kroje: string;
  readonly zajete: string | null;
  readonly kartek: number;
  readonly poza: string[];
}

type OknoZNagraniem = typeof globalThis & { wydruki: Wydruk[]; zleKlatki: string[]; poKliknieciu: string | null; wystajace: () => string[] };

async function zwolnij(page: Page): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: ILE_RAZY_WOLNIEJ });
}

async function nagrywaj(page: Page): Promise<void> {
  await page.evaluate(`globalThis.wystajace = ${wystajace.toString()}; undefined;`);
  await page.evaluate(() => {
    const okno = globalThis as OknoZNagraniem;
    const region = document.querySelector('[role="region"][aria-label="Podgląd opisu"]')!;
    okno.wydruki = [];
    okno.zleKlatki = [];
    okno.poKliknieciu = null;

    window.print = () => { okno.wydruki.push({ kroje: document.fonts.status, zajete: region.getAttribute('aria-busy'), kartek: region.querySelectorAll('article').length, poza: okno.wystajace() }); };

    let odPomiaruZmienione = true;
    const zmiana = (): void => { odPomiaruZmienione = true; };

    new MutationObserver(zmiana).observe(region, { attributes: true, characterData: true, childList: true, subtree: true });
    document.fonts.addEventListener('loading', zmiana);
    document.fonts.addEventListener('loadingdone', zmiana);

    const klatka = (): void => {
      if (odPomiaruZmienione && region.getAttribute('aria-busy') !== 'true') {
        odPomiaruZmienione = false;
        okno.zleKlatki.push(...okno.wystajace());
      }

      requestAnimationFrame(klatka);
    };

    requestAnimationFrame(klatka);
  });
}

test('na wolnym komputerze „Drukuj” zaraz po „Wszystkie kroki” czeka na spóźnione kroje i drukuje ułożone kartki', async ({ page }) => {
  let spoznionych = 0;
  const { promise: poNacisnieciuDrukuj, resolve: puscKroje } = Promise.withResolvers<void>();

  await page.route(/KaTeX.*\.woff2/, async (r) => {
    spoznionych++;
    await poNacisnieciuDrukuj;
    await r.continue();
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Stopa', exact: true }).click();
  await expect(odpowiedz(page)).toBeVisible();
  await doDruku(page, 'Opis obliczeń');
  await expect(podglad(page)).toHaveAttribute('aria-busy', 'true');
  const skrot = await ile(podglad(page).getByRole('article'));
  await page.getByRole('button', { name: 'Pozycje' }).click();
  await nagrywaj(page);
  await zwolnij(page);

  await page.evaluate(() => {
    const przyciski = [...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')];
    const [kroki, drukuj] = ['Wszystkie kroki', 'Drukuj'].map((nazwa) => przyciski.find((p) => p.textContent === nazwa)!) as [HTMLButtonElement, HTMLButtonElement];
    kroki.click();

    setTimeout(() => {
      drukuj.click();
      setTimeout(() => { (globalThis as OknoZNagraniem).poKliknieciu = drukuj.textContent; });
    });
  });
  await expect.poll(() => page.evaluate(() => (globalThis as OknoZNagraniem).poKliknieciu), CZESTO).not.toBeNull();
  puscKroje();
  await expect.poll(() => page.evaluate(() => (globalThis as OknoZNagraniem).wydruki.length), { ...CZESTO, timeout: 20_000 }).toBe(1);

  const { wydruki: [wydruk], zleKlatki, poKliknieciu } = await page.evaluate(() => { const { wydruki, zleKlatki: zle, poKliknieciu: napis } = globalThis as OknoZNagraniem;

    return { wydruki, zleKlatki: zle, poKliknieciu: napis }; });

  expect(spoznionych).toBeGreaterThan(2);
  expect(poKliknieciu).toBe('Układam kartki');
  expect(wydruk).toEqual({ kroje: 'loaded', zajete: 'false', kartek: expect.any(Number), poza: [] });
  expect(wydruk!.kartek).toBeGreaterThan(skrot);
  expect(zleKlatki).toEqual([]);
  await expect(page.getByRole('button', { name: 'Drukuj', exact: true })).toBeVisible();
});
