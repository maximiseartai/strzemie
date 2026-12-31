import type { Page } from '@playwright/test';
import { ile } from './lista.ts';
import { podglad, poUlozeniu, wystajace } from './papier.ts';
import { doDruku, expect, odpowiedz, test } from './zaplecze.ts';

test.use({ pierwszyRaz: true });

const SPOZNIENIE_KROJU_MS = 900;

const ILE_RAZY_WOLNIEJ = 5;

interface Wydruk {
  readonly kroje: string;
  readonly zajete: string | null;
  readonly kartek: number;
  readonly poza: string[];
}

type OknoZNagraniem = typeof globalThis & { wydruki: Wydruk[]; zleKlatki: string[]; napisyPrzycisku: (string | null)[]; wystajace: () => string[] };

async function zwolnij(page: Page, browserName: string): Promise<void> {
  if (browserName !== 'chromium') return;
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
    okno.napisyPrzycisku = [];

    window.print = () => { okno.wydruki.push({ kroje: document.fonts.status, zajete: region.getAttribute('aria-busy'), kartek: region.querySelectorAll('article').length, poza: okno.wystajace() }); };

    const przycisk = [...document.querySelectorAll('[role="dialog"] button')].find(({ textContent: napis }) => napis === 'Drukuj')!;

    new MutationObserver(() => { okno.napisyPrzycisku.push(przycisk.textContent); }).observe(przycisk, { childList: true, characterData: true, subtree: true });

    const klatka = (): void => {
      if (region.getAttribute('aria-busy') !== 'true') okno.zleKlatki.push(...okno.wystajace());
      requestAnimationFrame(klatka);
    };

    requestAnimationFrame(klatka);
  });
}

test('na wolnym komputerze „Drukuj” zaraz po „Pełne kroki” czeka na spóźnione kroje i drukuje ułożone kartki', async ({ page, browserName }) => {
  let spoznionych = 0;

  await page.route(/KaTeX.*\.woff2/, async (r) => {
    spoznionych++;
    await new Promise((dalej) => { setTimeout(dalej, SPOZNIENIE_KROJU_MS); });
    await r.continue();
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Stopa', exact: true }).click();
  await expect(odpowiedz(page)).toBeVisible();
  await doDruku(page, 'Opis obliczeń');
  await poUlozeniu(page);
  const skrot = await ile(podglad(page).getByRole('article'));
  await page.getByRole('button', { name: 'Pozycje' }).click();
  await nagrywaj(page);
  await zwolnij(page, browserName);

  await page.evaluate(() => {
    const przyciski = [...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')];
    const [kroki, drukuj] = ['Pełne kroki', 'Drukuj'].map((nazwa) => przyciski.find((p) => p.textContent === nazwa)!) as [HTMLButtonElement, HTMLButtonElement];
    kroki.click();

    setTimeout(() => {
      drukuj.click();
    });
  });
  await expect.poll(() => page.evaluate(() => (globalThis as OknoZNagraniem).wydruki.length), { timeout: 20_000 }).toBe(1);

  await expect(page.getByRole('button', { name: 'Drukuj', exact: true })).toBeVisible();

  const { wydruki: [wydruk], zleKlatki, napisyPrzycisku } = await page.evaluate(() => {
    const { wydruki, zleKlatki: zle, napisyPrzycisku: napisy } = globalThis as OknoZNagraniem;

    return { wydruki, zleKlatki: zle, napisyPrzycisku: napisy };
  });

  expect(spoznionych).toBeGreaterThan(2);
  expect(napisyPrzycisku).toContain('Układam kartki');
  expect(wydruk).toEqual({ kroje: 'loaded', zajete: 'false', kartek: expect.any(Number), poza: [] });
  expect(wydruk!.kartek).toBeGreaterThan(skrot);
  expect(zleKlatki).toEqual([]);
});
