import type { Locator, Page } from '@playwright/test';
import { odczytaj } from './lista.ts';
import { bledyOdstepow } from './odstepy-ekranu.ts';
import { expect, otworzWidok, test, wykres } from './zaplecze.ts';

interface Pole { lewa: number; prawa: number; gora: number; dol: number }

const NAJMNIEJSZY_ODSTEP = 8;

const OKNA = [{ width: 1728, height: 1084 }, { width: 1440, height: 900 }, { width: 900, height: 800 }];

const pola = (co: Locator): Promise<Pole[]> => odczytaj(co, (lista) => lista.map((e) => {
  const { left, right, top, bottom } = e.getBoundingClientRect();

  return { lewa: left, prawa: right, gora: top, dol: bottom };
}));

const zachodza = (a: Pole, b: Pole): boolean => Math.min(a.prawa, b.prawa) - Math.max(a.lewa, b.lewa) > 1 && Math.min(a.dol, b.dol) - Math.max(a.gora, b.gora) > 1;

async function sprawdz(page: Page, okno: string): Promise<void> {
  const schemat = page.getByRole('group', { name: 'Schemat belki' });
  await expect(schemat).toBeVisible();
  await expect(async () => {
    const podpisy = await pola(schemat.getByRole('slider', { name: /, wartość/ }).locator('text'));
    const pasma = await pola(schemat.getByRole('slider', { name: /obciążenie liniowe, położenie$/ }).locator('path'));
    expect(podpisy, okno).toHaveLength(3);
    expect(pasma.length, okno).toBeGreaterThanOrEqual(2);
    expect(podpisy.flatMap((a, i) => [...podpisy.slice(i + 1), ...pasma].filter((b) => zachodza(a, b))), `${okno}: podpis leży na czymś`).toEqual([]);
  }).toPass({ timeout: 4000 });

  const [moment] = await pola(wykres(page, 'Moment zginający').locator('text').filter({ hasText: /^0$/ }));
  const przyciski = await pola(page.getByRole('main').getByRole('button', { name: /^(Pręty|Linie wpływu|Tabela)$/ }).or(page.getByRole('group', { name: 'Co pokazują wykresy' })));
  const reakcje = Math.max(...(await pola(schemat)).map((p) => p.dol));
  expect(przyciski, okno).toHaveLength(4);

  for (const p of przyciski) {
    expect(moment!.gora - p.dol, `${okno}: przyciski i oś wykresu`).toBeGreaterThanOrEqual(NAJMNIEJSZY_ODSTEP);
    expect(p.gora - reakcje, `${okno}: schemat i przyciski`).toBeGreaterThanOrEqual(NAJMNIEJSZY_ODSTEP);
  }
}

test('na Wykresach podpisy obciążeń mają swoje miejsce, a przyciski nie dotykają wykresu', async ({ page, isMobile }) => {
  await page.goto('/');
  await otworzWidok(page, 'Wykresy');

  if (isMobile) return sprawdz(page, 'telefon');

  for (const okno of OKNA) {
    await page.setViewportSize(okno);
    await sprawdz(page, `${okno.width} px`);
  }
});

const WYSOKOSCI_OKNA = [640, 700, 760, 820, 860, 900, 960, 1040];

test('liczby na wykresach nie wchodzą na siebie w żadnej wysokości okna', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Na telefonie wykresy przewijają się i mają stałą wysokość.');
  await page.goto('/');
  await otworzWidok(page, 'Wykresy');
  await expect(wykres(page, 'Moment zginający')).toBeVisible();

  for (const stan of [/^To obciążenie/, /^Obwiednia/]) {
    await page.getByRole('button', { name: stan }).click();

    for (const height of WYSOKOSCI_OKNA) {
      await page.setViewportSize({ width: 1280, height });
      await expect.poll(() => bledyOdstepow(page), `${stan.source}, okno ${height} px`).toEqual([]);
    }
  }
});
