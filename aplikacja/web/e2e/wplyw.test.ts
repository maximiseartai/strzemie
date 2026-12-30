/** Linie wpływu: siłę 1 kN prowadzi się po belce, a rzędna i wynik idą za nią w tej samej klatce. Oczekiwane liczby są ze wzorów belki swobodnej. */
import type { Page } from '@playwright/test';
import { expect, otworzWidok, przeciagnij, test } from './zaplecze.ts';

const L = 6;
/** Moment w przekroju `a`, gdy siła 1 kN stoi w `x`. */
const eta = (a: number, x: number) => (x <= a ? (x * (L - a)) / L : (a * (L - x)) / L);
const pl = (v: number, miejsca = 2) => v.toFixed(miejsca).replace('.', ',').replace('-', '−');

async function otworz(page: Page): Promise<void> {
  await page.goto('/');
  await otworzWidok(page, 'Wykresy');
  await page.getByRole('button', { name: 'Linie wpływu' }).click();
}
const sila = (page: Page) => page.getByRole('slider', { name: 'Siła 1 kN na belce' });
const przekroj = (page: Page) => page.getByRole('slider', { name: 'Kursor na belce' });
const rysunek = (page: Page) => page.getByRole('group', { name: /^Linia wpływu\./ });
const wynik = (page: Page) => rysunek(page).locator('[data-wynik]');

/** Od lewego końca co pół metra, tak jak klawiszem ze Shiftem. */
async function ustaw(page: Page, co: ReturnType<typeof sila>, metry: number): Promise<void> {
  await co.press('Home');
  for (let i = 0; i < metry * 2; i++) await co.press('Shift+ArrowRight');
}

test('rzędna pod siłą jest wartością momentu w przekroju, gdziekolwiek stoi siła', async ({ page }) => {
  await otworz(page);
  await ustaw(page, przekroj(page), 2);
  for (const x of [1, 2, 4.5]) {
    await ustaw(page, sila(page), x);
    await expect(wynik(page)).toHaveText(`M = ${pl(eta(2, x))} kNm`);
    await expect(rysunek(page).getByText(`η = ${pl(eta(2, x))}`)).toBeVisible();
  }
});

test('przeciągana siła zmienia rzędną, wynik i wykres momentów w tej samej klatce', async ({ page }) => {
  await otworz(page);
  const przed = await wynik(page).textContent();
  await przeciagnij(page, sila(page).locator('circle').first(), 60, 0);
  await expect(wynik(page)).not.toHaveText(przed!);
  const r = (await sila(page).locator('circle').first().boundingBox())!;
  await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
  await page.mouse.down();
  // Zdarzenie i odczyt w jednym zadaniu przeglądarki, bez czekania na cokolwiek: wszystko trafia do klatki, w której ruszyła się ręka.
  const [a, b] = await sila(page).evaluate((el) => {
    const svg = el.closest('svg')!;
    const stan = () => ({ x: el.getAttribute('aria-valuenow'), wynik: svg.querySelector('[data-wynik]')!.textContent, liczby: el.textContent, sciezki: [...svg.querySelectorAll('path')].map((p) => p.getAttribute('d')).join() });
    const przedtem = stan();
    const q = el.querySelector('circle')!.getBoundingClientRect();
    el.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 1, clientX: q.x + q.width / 2 + 25, clientY: q.y }));
    return [przedtem, stan()];
  });
  for (const co of ['x', 'wynik', 'liczby', 'sciezki'] as const) expect(b![co], co).not.toBe(a![co]);
  await page.mouse.up();
});

test('najgorsze ustawienie: siła nad przekrojem i obciążenie na całej belce, a przycisk je tam stawia', async ({ page }) => {
  await otworz(page);
  await ustaw(page, przekroj(page), 2);
  // Trójkąt o wysokości 4/3 m i podstawie 6 m ma pole 4 m².
  const jednaSila = page.getByRole('button', { name: `siła w 2,00 m: ${pl(eta(2, 2))} kNm` });
  const rozlozone = page.getByRole('button', { name: '1 kN/m na 0,00–6,00 m: 4,00 kNm' });
  await rozlozone.click();
  await expect(rozlozone).toHaveAttribute('aria-pressed', 'true');
  await expect(wynik(page)).toHaveText('M = 4,00 kNm');
  await expect(sila(page)).toHaveCount(0);
  await jednaSila.click();
  await expect(sila(page)).toHaveAttribute('aria-valuenow', '2');
  await expect(wynik(page)).toHaveText(`M = ${pl(eta(2, 2))} kNm`);
});

test('reakcja i siła poprzeczna: skok o 1 w przekroju widać po obu stronach', async ({ page }) => {
  await otworz(page);
  await ustaw(page, przekroj(page), 2);
  const wybor = page.getByRole('combobox', { name: 'Linia wpływu' });
  await wybor.click();
  await page.getByRole('option', { name: 'Siła poprzeczna w przekroju' }).click();
  await ustaw(page, sila(page), 2);
  await expect(wynik(page)).toHaveText('V = −0,333 | 0,667 kN');
  await wybor.click();
  await page.getByRole('option', { name: 'Reakcja B' }).click();
  await expect(przekroj(page)).toHaveCount(0);
  await ustaw(page, sila(page), 4.5);
  await expect(wynik(page)).toHaveText('RB = 0,750 kN');
});

test('klawisz L otwiera linię wpływu i wraca do wykresów, a schemat wraca razem z nimi', async ({ page }) => {
  await page.goto('/');
  await otworzWidok(page, 'Wykresy');
  const schemat = page.getByRole('group', { name: 'Schemat belki' });
  await expect(schemat).toBeVisible();
  await page.keyboard.press('l');
  await expect(rysunek(page)).toBeVisible();
  await expect(schemat).toHaveCount(0);
  await page.keyboard.press('l');
  await expect(schemat).toBeVisible();
  await expect(page.getByRole('img', { name: /^Moment zginający/ })).toBeVisible();
});
