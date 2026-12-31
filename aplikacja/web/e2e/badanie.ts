import { AxeBuilder } from '@axe-core/playwright';
import type { Page } from '@playwright/test';

import { bledyOdstepow } from './odstepy-ekranu.ts';
import { expect } from './zaplecze.ts';

const TELEFON_DO = 768;

const SREDNIE_OKNO = { width: 900, height: 800 };

const ustalSie = (page: Page): Promise<void> => page.evaluate(async () => {
  for (let spokojne = 0; spokojne < 3; spokojne++) {
    await new Promise(requestAnimationFrame);

    if (document.getAnimations().some((a) => a.playState === 'running' && a.effect?.getComputedTiming().iterations !== Infinity)) spokojne = -1;
  }
});

async function sprawdzOdstepy(page: Page, ekran: string): Promise<void> {
  await ustalSie(page);
  expect.soft(await bledyOdstepow(page), `${ekran}, okno ${page.viewportSize()!.width} px`).toEqual([]);
}

export async function zbadaj(page: Page, ekran: string): Promise<void> {
  await ustalSie(page);
  const { violations } = await new AxeBuilder({ page }).analyze();

  const powazne = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(' ')} | ${n.html.slice(0, 160)} | ${n.any[0]?.message ?? n.all[0]?.message ?? v.help}`));

  expect.soft(powazne, ekran).toEqual([]);
  await sprawdzOdstepy(page, ekran);
  const okno = page.viewportSize()!;

  if (okno.width < TELEFON_DO) return;
  await page.setViewportSize(SREDNIE_OKNO);
  await sprawdzOdstepy(page, ekran);
  await page.setViewportSize(okno);
  await ustalSie(page);
}
