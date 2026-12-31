import type { Page } from '@playwright/test';
import { expect, odpowiedz, otworzGrupe, test, wpisz, zamknijGrupe, zMenu } from './zaplecze.ts';

const CO_SIE_NACISKA = 'a[href], button, input, select, textarea, summary, [role="slider"], [role="tab"], [role="option"], [role="menuitem"], [role="radio"], [role="switch"], [role="checkbox"]';

const przykryte = (page: Page): Promise<string[]> => page.getByRole('region', { name: 'Powiadomienia' }).evaluate((obszar, naciskane) => {
  const powiadomienia = [...obszar.querySelectorAll<HTMLElement>('[role="dialog"], [role="alertdialog"]')].map((e) => e.getBoundingClientRect());

  if (powiadomienia.length === 0) return ['nie ma powiadomienia'];

  const naWierzchu = (e: Element, x: number, y: number): boolean => {
    const pierwszy = document.elementsFromPoint(x, y).find((pod) => !obszar.contains(pod));

    return pierwszy !== undefined && (e.contains(pierwszy) || pierwszy.contains(e));
  };

  return [...document.querySelectorAll(naciskane)].filter((e) => !obszar.contains(e)).flatMap((e) => {
    const r = e.getBoundingClientRect();
    const zachodzi = powiadomienia.some((p) => r.left < p.right - 1 && r.right > p.left + 1 && r.top < p.bottom - 1 && r.bottom > p.top + 1);

    return r.width > 0 && zachodzi && naWierzchu(e, (r.left + r.right) / 2, (r.top + r.bottom) / 2) ? [(e.getAttribute('aria-label') ?? e.textContent ?? e.tagName).slice(0, 60)] : [];
  });
}, CO_SIE_NACISKA);

async function plikDoPola(page: Page, nazwaPola: string): Promise<void> {
  await page.locator(`input[type="file"][aria-label="${nazwaPola}"]`).setInputFiles({ name: 'zly.json', mimeType: 'application/json', buffer: Buffer.from('{"nazwa": "x"}') });
}

async function zadanieZInnaBelka(page: Page): Promise<void> {
  await zMenu(page, 'Zadanie dla studentów');
  await page.getByRole('button', { name: 'Wróć do belki' }).click();
  await otworzGrupe(page, 'Kształt');
  await wpisz(page.getByRole('textbox', { name: /^Wysokość/ }).first(), '600');
  await zMenu(page, 'Zadanie dla studentów');
}

const NA_BELCE = {
  'zadanie wzięło belkę z ekranu': async (page) => {
    await zadanieZInnaBelka(page);
    await page.getByRole('button', { name: 'Weź belkę z ekranu' }).click();
  },
  'zły plik z zadaniem': async (page) => {
    await zMenu(page, 'Zadanie dla studentów');
    await page.getByRole('button', { name: 'Inne zadania' }).click();
    await plikDoPola(page, 'Plik zadania');
  },
  'zastosowana propozycja': async (page) => {
    await otworzGrupe(page, 'Obciążenia');
    await wpisz(page.getByRole('textbox', { name: 'Użytkowe, wartość, kN/m' }), '20');
    await zamknijGrupe(page);
    await page.getByRole('button', { name: 'Zaproponuj zmiany' }).click();
    await page.getByRole('button', { name: 'Zastosuj' }).click();
  },
  'znaleziona belka': async (page) => {
    await page.getByRole('main').getByRole('button', { name: 'Znajdź belkę' }).click();
    await page.getByRole('button', { name: 'Weź tę belkę' }).click();
  },
  'strop zastąpił obciążenia': async (page) => {
    await otworzGrupe(page, 'Obciążenia');
    await page.getByRole('button', { name: 'Dodaj: Strop' }).click();
  },
  'skopiowany link': (page) => zMenu(page, 'Skopiuj link do belki'),
  'usunięty projekt na liście': async (page) => {
    await otworzGrupe(page, 'Kształt');
    await wpisz(page.getByRole('textbox', { name: /^Wysokość/ }).first(), '600');
    await expect(page.getByText('Zapisano', { exact: true })).toBeAttached();
    await zMenu(page, 'Projekty');
    await page.getByRole('dialog', { name: 'Projekty' }).getByRole('button', { name: /^Usuń „/ }).click();
  },
} satisfies Record<string, (page: Page) => Promise<void>>;

const PIERWSZY_EKRAN = { 'Rama z projektu': 'Skopiuj link do konstrukcji', Słup: 'Skopiuj link do słupa', Stopa: 'Skopiuj link do konstrukcji', Ściana: 'Skopiuj link do ściany', Płyta: 'Skopiuj link do płyty', Strop: 'Skopiuj link do stropu' } as const;

for (const [kiedy, doprowadz] of Object.entries(NA_BELCE)) {
  test(`${kiedy}: powiadomienie niczego do naciśnięcia nie przykrywa`, async ({ page }) => {
    await page.goto('/');
    await doprowadz(page);
    await expect.poll(() => przykryte(page)).toEqual([]);
  });
}

test.describe('na pozostałych elementach', () => {
  test.use({ pierwszyRaz: true });

  for (const [karta, polecenie] of Object.entries(PIERWSZY_EKRAN)) {
    test(`${karta}: powiadomienie o linku niczego do naciśnięcia nie przykrywa`, async ({ page }) => {
      await page.goto('/');
      await page.getByRole('main').getByRole('button', { name: karta, exact: true }).click();
      await expect(odpowiedz(page)).toBeVisible();
      await zMenu(page, polecenie);
      await expect.poll(() => przykryte(page)).toEqual([]);
    });
  }
});
