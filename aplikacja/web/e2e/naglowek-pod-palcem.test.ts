import type { Page } from '@playwright/test';

import { odczytaj } from './lista.ts';
import { expect, menuBelki, otworzGrupe, otworzWidok, przerwaWGescie, test, ustoi, zMenu } from './zaplecze.ts';

const TELEFON = { width: 390, height: 844 };

const NAGLOWEK = 'button[aria-expanded]:not([aria-haspopup]):not([role="combobox"]):not([disabled]):not([aria-disabled="true"])';

const karta = (nazwa: string) => (page: Page) => page.getByRole('button', { name: nazwa, exact: true }).click();

const obliczenia = (nazwa: string) => async (page: Page) => {
  await karta(nazwa)(page);
  await otworzWidok(page, 'Obliczenia');
};

const zBelki = (nazwa: string) => (page: Page) => zMenu(page, nazwa);

const KONSTRUKCJE = {
  'słup, dane i odpowiedź': karta('Słup'),
  'słup, obliczenia': obliczenia('Słup'),
  'stopa, dane i odpowiedź': karta('Stopa'),
  'stopa, obliczenia': obliczenia('Stopa'),
  'ściana, dane': karta('Ściana'),
  'ściana, obliczenia': async (page: Page) => {
    await obliczenia('Ściana')(page);
    await expect(page.getByRole('button', { name: /^Krzyżulce/ })).toBeVisible();
  },
  'rama, dane': karta('Rama'),
  'rama, śnieg i wiatr': async (page: Page) => {
    await karta('Rama')(page);
    await page.getByRole('button', { name: 'Śnieg i wiatr' }).click();
  },
};

const BELKA = {
  'dane i odpowiedź': (page: Page) => expect(menuBelki(page)).toBeVisible(),
  'więcej pól w grupie': (page: Page) => otworzGrupe(page, 'Zbrojenie'),
  'warstwy stropu': async (page: Page) => {
    await otworzGrupe(page, 'Obciążenia');
    await page.getByRole('button', { name: 'Dodaj: Strop' }).click();
  },
  pożar: async (page: Page) => {
    await otworzGrupe(page, 'Obciążenia');
    await page.getByRole('button', { name: /^Sprawdź pożar/ }).click();
  },
  obliczenia: (page: Page) => otworzWidok(page, 'Obliczenia'),
  'szybki algorytm': zBelki('Szybki algorytm'),
  'dokładność programu': zBelki('Dokładność programu'),
  'porównanie wyników': zBelki('Porównaj z innym wynikiem'),
  'mechanika budowli': zBelki('Mechanika budowli'),
  'ile uniesie': (page: Page) => page.getByRole('button', { name: 'Ile jeszcze uniesie' }).click(),
};

async function ruchyPoKliknieciu(page: Page): Promise<string[]> {
  await expect(page.locator(NAGLOWEK).locator('visible=true').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await ustoi(page, () => odczytaj(page.locator(NAGLOWEK), (e) => e.map((q) => Math.round(q.getBoundingClientRect().y)).join()));

  return page.evaluate(async (naglowek) => {
    const WYSTARCZY_NAGLOWKOW = 4;
    const DLUZEJ_NIZ_ANIMACJA_MS = 300;
    const naglowki = () => [...document.querySelectorAll<HTMLElement>(naglowek)].filter((e) => e.checkVisibility() && !e.closest('header, nav'));
    const miejsca = () => new Map(naglowki().map((e) => [e, e.getBoundingClientRect().y]));
    const ruchy: string[] = [];

    for (const kliknij of naglowki().slice(0, WYSTARCZY_NAGLOWKOW)) {
      for (const co of ['otwarcie', 'zamknięcie']) {
        if (!kliknij.isConnected || !kliknij.checkVisibility()) continue;
        kliknij.click();
        await new Promise((gotowe) => { setTimeout(gotowe); });
        const odRazu = miejsca();
        await new Promise((gotowe) => { setTimeout(gotowe, DLUZEJ_NIZ_ANIMACJA_MS); });

        for (const [e, y] of miejsca()) {
          const ruch = Math.round(y - (odRazu.get(e) ?? y));

          if (ruch !== 0) ruchy.push(`${co} „${kliknij.textContent.slice(0, 20)}”: „${e.textContent.slice(0, 20)}” jedzie o ${ruch} px`);
        }
      }
    }

    return ruchy;
  }, NAGLOWEK);
}

test.describe('nagłówek stoi od chwili kliknięcia', () => {
  test.use({ viewport: TELEFON });
  test.beforeEach(({ browserName, isMobile }) => { test.skip(browserName === 'chromium' && !isMobile, 'Wąski ekran w Chromium sprawdza telefon.'); });

  for (const [ekran, otworz] of Object.entries(BELKA)) {
    test(`belka: ${ekran}`, async ({ page }) => {
      await page.goto('/');
      await otworz(page);
      expect(await ruchyPoKliknieciu(page)).toEqual([]);
    });
  }

  test.describe('konstrukcje', () => {
    test.use({ pierwszyRaz: true });

    for (const [ekran, otworz] of Object.entries(KONSTRUKCJE)) {
      test(ekran, async ({ page }) => {
        await page.goto('/');
        await otworz(page);
        expect(await ruchyPoKliknieciu(page)).toEqual([]);
      });
    }
  });

  for (const trzyma of [60, 120]) {
    test(`drugie naciśnięcie trzymane ${trzyma} ms zamyka grupę, na której leżał palec`, async ({ page }) => {
      await page.goto('/');
      const grupa = page.getByRole('button', { name: /^Długość i podpory/ });

      const srodek = async () => {
        const { x, y, width, height } = (await grupa.boundingBox())!;

        return [x + width / 2, y + height / 2] as const;
      };

      await grupa.click();
      await expect(grupa).toHaveAttribute('aria-expanded', 'true');
      await page.mouse.move(...(await srodek()));
      await page.mouse.down();
      await przerwaWGescie(page, trzyma);
      await page.mouse.up();
      await expect(grupa).toHaveAttribute('aria-expanded', 'false');
    });
  }
});
