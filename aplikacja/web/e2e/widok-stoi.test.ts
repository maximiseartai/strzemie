import type { Page } from '@playwright/test';

import { expect, menuBelki, odpowiedz, otworzWidok, test, ustoi, zMenu } from './zaplecze.ts';

interface ZrodloPrzesuniecia {
  readonly node: Node | null;
  readonly previousRect: DOMRectReadOnly;
  readonly currentRect: DOMRectReadOnly;
}

interface Przesuniecie extends PerformanceEntry {
  readonly sources: readonly ZrodloPrzesuniecia[];
}

declare global {
  interface Window {
    ruchyPodPalcem: string[];
  }
}

const zakladka = (nazwa: '3D' | 'Wykresy' | 'Próba' | 'Obliczenia') => (page: Page) => otworzWidok(page, nazwa);

const zBelki = (nazwa: string) => (page: Page) => zMenu(page, nazwa);

const WIDOKI_BELKI = {
  wykresy: zakladka('Wykresy'),
  próba: zakladka('Próba'),
  obliczenia: zakladka('Obliczenia'),
  'ile uniesie': (page: Page) => page.getByRole('button', { name: 'Ile jeszcze uniesie' }).click(),
  'znajdź belkę': (page: Page) => page.getByRole('main').getByRole('button', { name: 'Znajdź belkę' }).click(),
  'mechanika budowli': zBelki('Mechanika budowli'),
  'zadanie dla studentów': zBelki('Zadanie dla studentów'),
  'szybki algorytm': zBelki('Szybki algorytm'),
  'dokładność programu': zBelki('Dokładność programu'),
  'porównanie wyników': zBelki('Porównaj z innym wynikiem'),
  'dowolny przekrój': zBelki('Dowolny przekrój'),
};

const KONSTRUKCJE = ['Słup', 'Stopa', 'Ściana', 'Płyta', 'Rama z projektu', 'Strop'];

const nagrywajRuchy = (page: Page): Promise<void> => page.evaluate(() => {
  const NACISKANE = 'a[href], button, input, select, textarea, summary, [role="slider"], [role="tab"], [role="radio"], [role="switch"]';
  const staloPrzedOtwarciem = new WeakSet<Node>(document.querySelectorAll('*'));
  let zmianaEkranu: number | null = null;
  const ruchy: string[] = [];
  window.ruchyPodPalcem = ruchy;

  new PerformanceObserver((lista) => {
    for (const { startTime, sources } of lista.getEntries() as Przesuniecie[]) {
      for (const { node, previousRect, currentRect } of sources) {
        const element = node instanceof Element ? node : node?.parentElement;

        if (!element || !(element.closest(NACISKANE) ?? element.querySelector(NACISKANE))) continue;

        if (staloPrzedOtwarciem.has(element)) zmianaEkranu ??= startTime;

        if (staloPrzedOtwarciem.has(element) && startTime === zmianaEkranu) continue;
        const nazwa = (element.getAttribute('aria-label') ?? element.textContent).slice(0, 40);
        ruchy.push(`„${nazwa}” z ${Math.round(previousRect.x)}, ${Math.round(previousRect.y)} na ${Math.round(currentRect.x)}, ${Math.round(currentRect.y)}`);
      }
    }
  }).observe({ type: 'layout-shift' });
});

async function ruchyPoOtwarciu(page: Page, otworz: (page: Page) => Promise<void>): Promise<string[]> {
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await nagrywajRuchy(page);
  await otworz(page);
  await page.waitForLoadState('networkidle');
  await ustoi(page, () => page.getByRole('main').innerText());

  return page.evaluate(() => window.ruchyPodPalcem);
}

async function konstrukcjaStoi(page: Page, karta: string): Promise<void> {
  await page.goto('/');
  const wybor = page.getByRole('main').getByRole('button', { name: karta, exact: true });
  await expect(wybor).toBeVisible();

  const poElemencie = await ruchyPoOtwarciu(page, async () => {
    await wybor.click();
    await expect(odpowiedz(page)).toBeVisible();
  });

  expect(poElemencie).toEqual([]);
  expect(await ruchyPoOtwarciu(page, zakladka('Obliczenia'))).toEqual([]);
}

test.beforeEach(({ browserName }) => { test.skip(browserName !== 'chromium', 'Tylko Chromium zgłasza przesunięcia układu.'); });

for (const [widok, otworz] of Object.entries(WIDOKI_BELKI)) {
  test(`belka, ${widok}: po otwarciu nic do naciśnięcia się nie przesuwa`, async ({ page }) => {
    await page.goto('/');
    await expect(menuBelki(page)).toBeVisible();
    await expect(odpowiedz(page)).toBeVisible();
    expect(await ruchyPoOtwarciu(page, otworz)).toEqual([]);
  });
}

test.describe('konstrukcje', () => {
  test.use({ pierwszyRaz: true });

  for (const karta of KONSTRUKCJE) {
    test(`${karta}: po otwarciu elementu i jego obliczeń nic do naciśnięcia się nie przesuwa`, ({ page }) => konstrukcjaStoi(page, karta));
  }

  test('Rama z projektu na pół ekranu: znacznik osi od razu stoi nad legendą', async ({ page }) => {
    await page.setViewportSize({ width: 638, height: 614 });
    await konstrukcjaStoi(page, 'Rama z projektu');
  });
});
