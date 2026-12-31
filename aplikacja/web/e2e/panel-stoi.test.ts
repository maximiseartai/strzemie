import type { Locator, Page } from '@playwright/test';

import { expect, odpowiedz, otworzGrupe, poKlatkach, test, wpisz } from './zaplecze.ts';

interface Konstrukcja {
  readonly otworz: (page: Page) => Promise<void>;
  readonly pole: string;
  readonly wartosci: readonly string[];
  readonly naKoncu: RegExp;
}

const karta = (nazwa: string, grupa?: RegExp) => async (page: Page) => {
  await page.getByRole('button', { name: nazwa, exact: true }).click();

  if (grupa) await page.getByRole('button', { name: grupa }).first().click();
};

const KONSTRUKCJE = {
  słup: { otworz: karta('Słup', /^Siły/), pole: 'Siła N, kN', wartosci: ['2600', '9000'], naKoncu: /nie wytrzyma/ },
  stopa: { otworz: karta('Stopa', /^Grunt/), pole: 'Opór gruntu, kPa', wartosci: ['180', '40'], naKoncu: /nie wytrzyma/ },
  rama: { otworz: karta('Rama'), pole: 'Śnieg, kN/m', wartosci: ['80', '900'], naKoncu: /102,6/ },
  strop: { otworz: karta('Strop'), pole: 'Użytkowe, kN/m²', wartosci: ['14', '80'], naKoncu: /./ },
} satisfies Readonly<Record<string, Konstrukcja>>;

async function skoki(pole: Locator, page: Page, { wartosci, naKoncu }: Pick<Konstrukcja, 'wartosci' | 'naKoncu'>): Promise<number[]> {
  await pole.scrollIntoViewIfNeeded();
  const miejsce = async () => Math.round((await pole.boundingBox())!.y);
  const start = await miejsce();
  const wynik: number[] = [];

  for (const wartosc of wartosci) {
    await wpisz(pole, wartosc);
    await poKlatkach(page, 18);
    wynik.push((await miejsce()) - start);
  }

  await expect(odpowiedz(page)).toHaveText(naKoncu);

  return wynik;
}

test('belka: pole, w którym ktoś pracuje, stoi, gdy wynik zmienia się na zły', async ({ page }) => {
  await page.goto('/');
  await otworzGrupe(page, 'Obciążenia');
  const pole = page.getByRole('textbox', { name: 'Słup na belce, wartość, kN' });
  expect(await skoki(pole, page, { wartosci: ['90', '400'], naKoncu: /nie wytrzyma|pęk/ })).toEqual([0, 0]);
});

test.describe('konstrukcje', () => {
  test.use({ pierwszyRaz: true });

  for (const [nazwa, konstrukcja] of Object.entries(KONSTRUKCJE)) {
    test(`${nazwa}: pole, w którym ktoś pracuje, stoi, gdy wynik zmienia się na zły`, async ({ page }) => {
      await page.goto('/');
      await konstrukcja.otworz(page);
      const pole = page.getByRole('textbox', { name: konstrukcja.pole }).first();
      expect(await skoki(pole, page, konstrukcja)).toEqual(konstrukcja.wartosci.map(() => 0));
    });
  }
});
