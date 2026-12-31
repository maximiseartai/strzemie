import { AxeBuilder } from '@axe-core/playwright';
import type { Page } from '@playwright/test';

import { bledyOdstepow } from './odstepy-ekranu.ts';
import { bledyWygladu } from './wyglad-przyciskow.ts';
import { expect, test } from './zaplecze.ts';

const STRONA_NIE_MA_RAMEK_WIEC_WYSTARCZY_JEDNA_KARTA = true;

const TELEFON_DO = 768;

const SREDNIE_OKNO = { width: 820, height: 800 };

type Naruszenie = Awaited<ReturnType<AxeBuilder['analyze']>>['violations'][number];

type Miejsce = Naruszenie['nodes'][number];

interface Zakres {
  readonly tylko?: string;
  readonly takzeLekkie?: boolean;
}

const jestPowazne = ({ impact }: Naruszenie): boolean => impact === 'serious' || impact === 'critical';

const jestStraznikiemFokusuZBaseUi = ({ id }: Naruszenie, { html }: Miejsce): boolean => id === 'aria-hidden-focus' && html.includes('data-base-ui-focus-guard');

const opis = ({ id, help }: Naruszenie, { target, html, any, all }: Miejsce): string => `${id}: ${target.join(' ')} | ${html.slice(0, 160)} | ${any[0]?.message ?? all[0]?.message ?? help}`;

async function czekajAzNicSieNiePrzenika(page: Page): Promise<void> {
  await page.evaluate(async () => {
    let spokojne = 0;

    while (spokojne < 3) {
      await new Promise(requestAnimationFrame);

      const cosSiePrzenika = document.getAnimations().some((a) => a.playState === 'running' && a.effect?.getComputedTiming().iterations !== Infinity);
      spokojne = cosSiePrzenika ? 0 : spokojne + 1;
    }
  });
}

async function odstepyWOknie(page: Page, ekran: string): Promise<void> {
  await czekajAzNicSieNiePrzenika(page);
  expect.soft(await bledyOdstepow(page), `${ekran}, okno ${page.viewportSize()!.width} px`).toEqual([]);
}

async function odstepyTakzeWSrednimOknie(page: Page, ekran: string): Promise<void> {
  await odstepyWOknie(page, ekran);
  const okno = page.viewportSize()!;

  if (okno.width < TELEFON_DO) {
    return;
  }

  await page.setViewportSize(SREDNIE_OKNO);
  await odstepyWOknie(page, ekran);
  await page.setViewportSize(okno);
  await czekajAzNicSieNiePrzenika(page);
}

export async function bezUwag(page: Page, ekran = test.info().title, { tylko, takzeLekkie = false }: Zakres = {}): Promise<void> {
  await czekajAzNicSieNiePrzenika(page);

  const axe = new AxeBuilder({ page }).setLegacyMode(STRONA_NIE_MA_RAMEK_WIEC_WYSTARCZY_JEDNA_KARTA);

  const { violations } = await (tylko === undefined ? axe : axe.include(tylko)).analyze();

  const uwagi = violations.flatMap((naruszenie) => {
    if (!takzeLekkie && !jestPowazne(naruszenie)) {
      return [];
    }

    return naruszenie.nodes.flatMap((miejsce) => (jestStraznikiemFokusuZBaseUi(naruszenie, miejsce) ? [] : [opis(naruszenie, miejsce)]));
  });

  expect.soft(uwagi, ekran).toEqual([]);

  if (tylko === undefined) {
    expect.soft(await bledyWygladu(page), ekran).toEqual([]);
    await odstepyTakzeWSrednimOknie(page, ekran);
  }
}
