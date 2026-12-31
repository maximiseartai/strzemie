import { AxeBuilder } from '@axe-core/playwright';
import type { Page } from '@playwright/test';

import { expect } from './zaplecze.ts';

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

export async function bezUwag(page: Page, ekran = '', { tylko, takzeLekkie = false }: Zakres = {}): Promise<void> {
  await czekajAzNicSieNiePrzenika(page);

  const axe = new AxeBuilder({ page });

  const { violations } = await (tylko === undefined ? axe : axe.include(tylko)).analyze();

  const uwagi = violations.flatMap((naruszenie) => {
    if (!takzeLekkie && !jestPowazne(naruszenie)) {
      return [];
    }

    return naruszenie.nodes.flatMap((miejsce) => (jestStraznikiemFokusuZBaseUi(naruszenie, miejsce) ? [] : [opis(naruszenie, miejsce)]));
  });

  expect.soft(uwagi, ekran).toEqual([]);
}
