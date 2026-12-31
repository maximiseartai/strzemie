import type { Page, TestInfo } from '@playwright/test';
import { naEkranie, Reka, rysunek } from './rysownik.ts';
import { expect, test, zMenu } from './zaplecze.ts';

test.use({ pierwszyRaz: true });

const p = (x: number, y: number, z = 0) => ({ x, y, z });

const [L, H, ROZSTAW, RAM, PIETER] = [6, 4, 6, 6, 3];

interface Ruchy {
  readonly klikniecia: number;
  readonly klawisze: number;
  readonly sekundy: number;
}

const ruchy = ({ klikniecia, klawisze, czas }: Reka): Ruchy => ({ klikniecia, klawisze, sekundy: Math.round(czas) });

async function portalOdZera(page: Page): Promise<Reka> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Narysuj sam' }).click();
  await expect(rysunek(page)).toBeVisible();
  const r = new Reka(page);

  for (const q of [p(0, 0), p(0, H), p(L, H), p(L, 0)]) await r.kliknij(await naEkranie(page, q));
  await r.klawisz('Escape');
  await r.klawisz('u');

  for (const q of [p(0, 0), p(L, 0)]) await r.kliknij(await naEkranie(page, q));
  await r.klawisz('q');
  await r.kliknij(await naEkranie(page, p(2.4, H)));
  await r.pisz('20');
  await r.klawisz('Enter');
  await r.klawisz('Escape');
  await r.klawisz('Escape');

  return r;
}

const opis = ({ prety, podpory, obciazenia }: { prety: number; podpory: number; obciazenia: number }): string => `Rysunek konstrukcji, prętów: ${prety}, podpór: ${podpory}, obciążeń: ${obciazenia}`;

async function pokazLiczby(testInfo: TestInfo, nazwa: string, r: Reka): Promise<void> {
  const body = JSON.stringify(ruchy(r));
  await testInfo.attach(nazwa, { body, contentType: 'application/json' });
}

test('hala z sześciu ram powstaje z jednej, w kilku klawiszach, i jedno cofnięcie zabiera pięć następnych', async ({ page }, testInfo) => {
  const r = await portalOdZera(page);
  const przed = ruchy(r);
  r.mysl();
  await r.klawisz('Control+d');
  await expect(page.getByRole('region', { name: 'Kopia, 3 pręty' })).toBeVisible();
  await r.klawisz('ArrowDown');
  await r.pisz(`${RAM - 1}x${ROZSTAW}`);
  await expect(rysunek(page).locator('[data-zapowiedz]')).toHaveAttribute('data-zapowiedz', String(5 * 3 + 5 * 2));
  await r.klawisz('Enter');
  await expect(rysunek(page)).toHaveAttribute('aria-label', opis({ prety: RAM * 3 + (RAM - 1) * 2, podpory: 2 * RAM, obciazenia: RAM }));
  expect(ruchy(r).klikniecia).toBe(przed.klikniecia);
  expect(ruchy(r).klawisze - przed.klawisze).toBeLessThanOrEqual(6);
  await pokazLiczby(testInfo, 'hala', r);
  await page.keyboard.press('Control+z');
  await expect(rysunek(page)).toHaveAttribute('aria-label', opis({ prety: 3, podpory: 2, obciazenia: 1 }));
});

test('rama trzypiętrowa powstaje z parteru, a podpory zostają na dole', async ({ page }, testInfo) => {
  const r = await portalOdZera(page);
  r.mysl();
  await r.klawisz('Control+d');
  await r.klawisz('ArrowUp');
  await r.pisz(`${PIETER - 1}x`);
  await r.klawisz('Enter');
  await expect(rysunek(page)).toHaveAttribute('aria-label', opis({ prety: PIETER * 3, podpory: 2, obciazenia: PIETER }));
  await pokazLiczby(testInfo, 'piętra', r);
});

test('kopia idzie za kursorem, klik stawia ją raz, a Esc odkłada', async ({ page }) => {
  await portalOdZera(page);
  await page.getByRole('button', { name: 'Powiel' }).click();
  await page.mouse.move(...(await naEkranie(page, p(L + 1, 1))), { steps: 4 });
  await page.mouse.move(...(await naEkranie(page, p(L + 2, 0))), { steps: 4 });
  await expect(rysunek(page).locator('[data-zapowiedz]')).toBeVisible();
  await page.mouse.dblclick(...(await naEkranie(page, p(L + 2, 0))));
  await expect(rysunek(page)).toHaveAttribute('aria-label', /prętów: [67], podpór: 4, obciążeń: 2/);
  await page.keyboard.press('Control+d');
  await expect(page.getByRole('region', { name: /^Kopia/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('region', { name: /^Kopia/ })).toHaveCount(0);
  await expect(rysunek(page)).toHaveAttribute('aria-label', /podpór: 4/);
});

test('skopiowana rama wkleja się do nowej konstrukcji', async ({ page }) => {
  await portalOdZera(page);
  await page.keyboard.press('Control+c');
  await zMenu(page, 'Nowa konstrukcja');
  await page.getByRole('button', { name: 'Narysuj sam' }).click();
  await expect(rysunek(page)).toHaveAttribute('aria-label', opis({ prety: 0, podpory: 0, obciazenia: 0 }));
  await page.keyboard.press('Control+v');
  await expect(page.getByRole('region', { name: 'Kopia, 3 pręty' })).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(rysunek(page)).toHaveAttribute('aria-label', opis({ prety: 3, podpory: 2, obciazenia: 1 }));
});
