import type { Page } from '@playwright/test';

import { bledyOdstepow } from './odstepy-ekranu.ts';
import { bledyWygladu } from './wyglad-przyciskow.ts';
import { expect, test, zMenu } from './zaplecze.ts';

const METODY = ['Reakcje i siły wewnętrzne', 'Przemieszczenie punktu', 'Metoda sił', 'Metoda przemieszczeń', 'Metoda przemieszczeń, macierzowo', 'Drgania z masami', 'Nośność graniczna', 'Stateczność ramy', 'Linie wpływu', 'Twierdzenia o wzajemności'];

const UKLADY = ['Belka na trzech podporach', 'Rama ze słupem i ryglem', 'Kratownica'];

const SREDNIE_OKNO = { width: 820, height: 800 };

async function wybierz(page: Page, lista: string, opcja: string): Promise<void> {
  await page.getByRole('combobox', { name: lista, exact: true }).click();
  await page.getByRole('option', { name: opcja, exact: true }).click();
  await expect(page.getByRole('listbox')).toHaveCount(0);
}

for (const metoda of METODY) {
  test(`${metoda}: napisy z różnych części rysunku nie leżą na sobie`, async ({ page, isMobile }) => {
    await page.goto('/');
    await zMenu(page, 'Mechanika budowli');

    if (!isMobile) await page.setViewportSize(SREDNIE_OKNO);

    for (const uklad of UKLADY) {
      await wybierz(page, 'Układ', uklad);
      await wybierz(page, 'Metoda', metoda);
      await expect.poll(async () => [...await bledyOdstepow(page), ...await bledyWygladu(page)], uklad).toEqual([]);
    }
  });
}
