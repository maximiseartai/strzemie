import type { Page } from '@playwright/test';

import { PRZYKLADY } from '../src/przemieszczenia/zadania.ts';
import { expect, menuBelki, otworzSzczegoly, otworzWidok, poKlatkach, przerwaWGescie, test, zMenu } from './zaplecze.ts';

const karta = (nazwa: string) => (page: Page) => page.getByRole('button', { name: nazwa, exact: true }).click();

const kartaIWidok = (nazwa: string, widok: '3D' | 'Wykresy' | 'Próba') => async (page: Page) => {
  await karta(nazwa)(page);
  await otworzWidok(page, widok);
};

const metoda = (nazwa: string, uklad: string) => async (page: Page) => {
  await zMenu(page, 'Mechanika budowli');

  for (const [lista, opcja] of [['Układ', uklad], ['Metoda', nazwa]] as const) {
    await page.getByRole('combobox', { name: lista, exact: true }).click();
    await page.getByRole('option', { name: opcja, exact: true }).click();
    await expect(page.getByRole('option')).toHaveCount(0);
  }
};

const BELKA = {
  '3D': (page: Page) => expect(page.getByRole('slider', { name: 'Miejsce przekroju' })).toBeVisible(),
  wykresy: (page: Page) => otworzWidok(page, 'Wykresy'),
  próba: (page: Page) => otworzWidok(page, 'Próba'),
  przekrój: (page: Page) => otworzSzczegoly(page, 'Przekrój'),
  'znajdź belkę': (page: Page) => page.getByRole('main').getByRole('button', { name: 'Znajdź belkę' }).click(),
  'dowolny przekrój': (page: Page) => zMenu(page, 'Dowolny przekrój'),
  'mechanika budowli': (page: Page) => zMenu(page, 'Mechanika budowli'),
  'linie wpływu': metoda('Linie wpływu', PRZYKLADY.ramaSciskana.nazwa),
  'stateczność ramy': metoda('Stateczność ramy', PRZYKLADY.ramaSciskana.nazwa),
  'stan naprężenia': (page: Page) => zMenu(page, 'Stan naprężenia'),
};

const KONSTRUKCJE = {
  rama: karta('Rama'),
  ściana: karta('Ściana'),
  płyta: karta('Płyta'),
  słup: karta('Słup'),
  'słup, próba': kartaIWidok('Słup', 'Próba'),
  stopa: karta('Stopa'),
  'strop z góry': karta('Strop'),
  'strop w przestrzeni': kartaIWidok('Strop', '3D'),
};

interface Pociagniecie {
  readonly nazwa: string;
  readonly od: readonly [number, number];
  readonly dokad: readonly [number, number];
}

const oznaczPowierzchnie = (page: Page): Promise<number> => page.evaluate(() => {
  const UCHWYTY_W_SVG = '[data-klocek], [data-uchwyt], [data-wymiar]';
  const zGestem = [...document.querySelectorAll('*')].filter((e) => /none|pan-y/.test(getComputedStyle(e).touchAction) || e.matches(UCHWYTY_W_SVG));

  for (const [nr, e] of zGestem.entries()) e.setAttribute('data-powierzchnia', String(nr));

  return zGestem.length;
});

const pociagniecie = (page: Page, nr: number): Promise<Pociagniecie | null> => page.evaluate((numer) => {
  const NAJDLUZSZE_POCIAGNIECIE = 130;
  const e = document.querySelector(`[data-powierzchnia="${numer}"]`);

  if (!e?.checkVisibility()) return null;
  const r = e.getBoundingClientRect();
  const x = Math.min(Math.max(r.x + r.width / 2, 12), innerWidth - 12);
  const y = r.y + r.height / 2;
  const naWierzchu = document.elementFromPoint(x, y);

  if (!naWierzchu || !e.contains(naWierzchu)) return null;
  const wBok = Math.min(NAJDLUZSZE_POCIAGNIECIE, Math.max(r.width / 2 - 8, 60)) * (x > innerWidth / 2 ? -1 : 1);

  return { nazwa: `${e.nodeName.toLowerCase()} „${e.getAttribute('aria-label') ?? e.getAttribute('data-uchwyt') ?? ''}”`, od: [x, y] as const, dokad: [x + wBok, y + 4] as const };
}, nr);

async function przepadleStukniecia(page: Page): Promise<string[]> {
  const NAJDLUZSZY_ROZPED_MS = 1700;
  const WYSTARCZY_POWIERZCHNI = 5;
  const MA_WLASNY_RUCH = /^(?:input|span) /;
  const cdp = await page.context().newCDPSession(page);
  const przycisk = page.getByRole('banner').getByRole('button').first();
  const dotyk = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...punkty: readonly (readonly [number, number])[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: punkty.map(([x, y], id) => ({ x, y, id })) });

  await przycisk.evaluate((b) => {
    for (const zdarzenie of ['pointerdown', 'mousedown', 'click']) {
      b.addEventListener(zdarzenie, (e) => {
        e.stopPropagation();

        if (zdarzenie === 'click') b.dataset['stukniecia'] = 'tak';
      }, { capture: true });
    }
  });
  await page.evaluate(() => {
    addEventListener('touchstart', ({ target }) => {
      target?.addEventListener('touchmove', (e) => {
        setTimeout(() => {
          if (!e.defaultPrevented) document.documentElement.dataset['rozped'] = 'tak';
        });
      }, { passive: true });
    }, { capture: true, passive: true });
  });
  const ile = await oznaczPowierzchnie(page);
  const przepadle: string[] = [];

  let sprawdzone = 0;

  for (let nr = 0; nr < ile && sprawdzone < WYSTARCZY_POWIERZCHNI; nr++) {
    const ruch = await pociagniecie(page, nr);

    if (ruch === null) continue;
    sprawdzone++;
    const { nazwa, od, dokad } = ruch;
    const { x, y, width, height } = (await przycisk.boundingBox())!;
    await dotyk('touchStart', od);

    for (let i = 1; i <= 5; i++) await dotyk('touchMove', [od[0] + ((dokad[0] - od[0]) * i) / 5, od[1] + ((dokad[1] - od[1]) * i) / 5]);
    await dotyk('touchEnd');
    await dotyk('touchStart', [x + width / 2, y + height / 2]);
    await dotyk('touchEnd');
    await przerwaWGescie(page, NAJDLUZSZY_ROZPED_MS);
    const doszlo = await przycisk.getAttribute('data-stukniecia');

    const rozped = await page.evaluate(() => document.documentElement.dataset['rozped'] !== undefined);

    if (doszlo === null) przepadle.push(`${nazwa}: stuknięcie przepadło`);

    if (rozped && !MA_WLASNY_RUCH.test(nazwa)) przepadle.push(`${nazwa}: ruch palca zostawia rozpęd`);
    await page.evaluate(() => { delete document.documentElement.dataset['rozped']; });
    await przycisk.evaluate((b) => { delete b.dataset['stukniecia']; });
  }

  expect(sprawdzone).toBeGreaterThan(0);

  return przepadle;
}

test.describe('stuknięcie zaraz po szybkim pociągnięciu', () => {
  test.beforeEach(({ isMobile }) => { test.skip(!isMobile, 'Rozpęd zostawia tylko palec.'); });

  for (const [ekran, otworz] of Object.entries(BELKA)) {
    test(`belka: ${ekran}`, async ({ page }) => {
      await page.goto('/');
      await expect(menuBelki(page)).toBeVisible();
      await otworz(page);
      await poKlatkach(page, 42);
      expect(await przepadleStukniecia(page)).toEqual([]);
    });
  }

  test.describe('konstrukcje', () => {
    test.use({ pierwszyRaz: true });

    for (const [ekran, otworz] of Object.entries(KONSTRUKCJE)) {
      test(ekran, async ({ page }) => {
        await page.goto('/');
        await otworz(page);
        await poKlatkach(page, 42);
        expect(await przepadleStukniecia(page)).toEqual([]);
      });
    }
  });
});
