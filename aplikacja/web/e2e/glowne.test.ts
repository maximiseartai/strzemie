/** Naprężenia w wybranym punkcie przekroju oraz faza I i II: punkt się chwyta, a kostka, linia rysy, koło Mohra i liczby idą za nim. */
import type { Page } from '@playwright/test';
import { teksty } from './lista.ts';
import { dane, expect, KLATKA, otworzGrupe, pokazWPrzekroju, przeciagnij, test, wpisz, zamknijGrupe } from './zaplecze.ts';

async function otworz(page: Page, co: 'Naprężenia w punkcie' | 'Faza I i II', x: string): Promise<void> {
  await page.goto('/');
  await page.getByRole('slider', { name: 'Miejsce przekroju' }).press('Enter');
  await wpisz(page.getByRole('textbox', { name: 'Miejsce od lewej, m' }), x);
  await pokazWPrzekroju(page, co);
}
const rysunek = (page: Page) => page.getByRole('group', { name: /^Naprężenia w punkcie \d/ });
const punkt = (page: Page) => rysunek(page).locator('[data-uchwyt="punkt"]');
const wysokosc = (page: Page) => page.getByRole('textbox', { name: 'Punkt nad spodem, mm' });
const zdanie = (page: Page) => page.getByRole('status').filter({ hasText: /beton|Beton/ });

/** Belka startowa 300 × 500: przy x = 0,4 m jeszcze bez rys, a w środku przęsła już zarysowana. */
test('od rozciąganego spodu do ściskanej góry kąt główny rośnie od zera przez 45° do 90°', async ({ page }) => {
  await otworz(page, 'Naprężenia w punkcie', '0,4');
  const kat = async () => Number(/kąt (\d+)°/.exec((await rysunek(page).getAttribute('aria-label'))!)![1]);
  await wpisz(wysokosc(page), '0');
  expect(await kat()).toBe(0);
  await wpisz(wysokosc(page), '500');
  expect(await kat()).toBe(90);
  await expect(zdanie(page)).toHaveText(/^Beton tu wytrzymuje: σ₁ to mniej niż 1%/);
  // Przeciągnięty w pobliże osi obojętnej punkt sam na nią przeskakuje.
  await wpisz(wysokosc(page), '240');
  await punkt(page).evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await przeciagnij(page, punkt(page), 0, 1);
  expect(await kat()).toBe(45);
});

test('zakres wzoru jest nazwany: w zarysowanym przekroju to naprężenia betonu, gdyby był cały', async ({ page }) => {
  await otworz(page, 'Naprężenia w punkcie', '2,6');
  await expect(zdanie(page)).toHaveText('Beton tu pękł. Takie naprężenia miałby, gdyby był cały.');
  await wpisz(wysokosc(page), '400');
  await expect(zdanie(page)).toHaveText('Przekrój jest zarysowany. Takie naprężenia miałby beton bez rys.');
  await rysunek(page).getByText('τ', { exact: true }).first().click();
  await expect(page.getByRole('dialog')).toContainText('dopóki beton jest cały');
});

test('przeciąganie zmienia punkt, kostkę, linię rysy, koło i liczby w tej samej klatce', async ({ page }) => {
  await otworz(page, 'Naprężenia w punkcie', '0,4');
  await punkt(page).evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await przeciagnij(page, punkt(page), 0, -30);
  expect(Number(await wysokosc(page).inputValue())).toBeGreaterThan(180);
  const r = (await punkt(page).boundingBox())!;
  await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
  await page.mouse.down();
  // Zdarzenie i odczyt w jednym zadaniu przeglądarki, więc wszystko, co się zmieniło, trafia do tej samej klatki. Mierzymy też, ile to trwa.
  const { przed, po, czas } = await punkt(page).evaluate((el) => {
    const svg = el.closest('svg')!;
    const stan = () => ({
      punkt: el.getAttribute('transform'), kostka: svg.querySelector('g[transform*="rotate"]')!.getAttribute('transform'),
      linie: [...svg.querySelectorAll('path')].map((p) => p.getAttribute('d')).join(), kolo: [...svg.querySelectorAll('circle')].map((c) => c.getAttribute('cy')).join(),
      liczby: [...svg.querySelectorAll('text')].map((t) => t.textContent).join(), pole: (document.querySelector('[aria-label="Punkt nad spodem, mm"]') as HTMLInputElement).value,
    });
    const a = stan();
    const p = el.getBoundingClientRect();
    const start = performance.now();
    for (let i = 1; i <= 20; i++) el.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 1, clientX: p.x + p.width / 2, clientY: p.y + p.height / 2 + i }));
    return { przed: a, czas: (performance.now() - start) / 20, po: stan() };
  });
  for (const k of Object.keys(przed) as (keyof typeof przed)[]) expect.soft(po[k], k).not.toBe(przed[k]);
  expect(czas).toBeLessThan(KLATKA);
  await page.mouse.up();
});

test('skręcanie: punkt przesuwa się też w bok, a na górze belki kostkę widać z góry', async ({ page }) => {
  await page.goto('/');
  await otworzGrupe(page, 'Obciążenia');
  await page.getByRole('button', { name: 'Dodaj: Obciążenie' }).click();
  await page.getByRole('menuitem', { name: /skręcając/i }).first().click();
  await wpisz(dane(page).getByRole('textbox', { name: /wartość, kNm$/ }), '20');
  await zamknijGrupe(page);
  await page.getByRole('slider', { name: 'Miejsce przekroju' }).press('Enter');
  await wpisz(page.getByRole('textbox', { name: 'Miejsce od lewej, m' }), '0,4');
  await pokazWPrzekroju(page, 'Naprężenia w punkcie');
  const wBok = page.getByRole('textbox', { name: 'Punkt w prawo od osi, mm' });
  await wpisz(wysokosc(page), '250');
  const tau = async () => Number(/τ (\d+,\d+)/.exec((await rysunek(page).getAttribute('aria-label'))!)![1]!.replace(',', '.'));
  // Po jednej stronie skręcanie dodaje się do ścinania, po drugiej odejmuje, a w osi zostaje samo ścinanie.
  const wartosci: number[] = [];
  for (const z of ['-150', '0', '150']) { await wpisz(wBok, z); wartosci.push(await tau()); }
  const [lewa, os, prawa] = wartosci as [number, number, number];
  expect(Math.max(lewa, prawa)).toBeGreaterThan(os + 0.3);
  expect(Math.abs(Math.abs(lewa - prawa) / 2 - os)).toBeLessThan(0.02);
  await wpisz(wBok, '0');
  await expect(rysunek(page).getByText('z boku belki')).toBeVisible();
  await wpisz(wysokosc(page), '500');
  await expect(rysunek(page).getByText('z góry belki')).toBeVisible();
});

test('faza I i II: ten sam moment, a rysa zmniejsza strefę ściskaną i przekazuje rozciąganie stali', async ({ page }) => {
  await otworz(page, 'Faza I i II', '2,6');
  const tabela = page.getByRole('table', { name: 'Przekrój w fazie I i II' });
  const wiersz = async (nazwa: string) => (await teksty(tabela.getByRole('row', { name: nazwa }).getByRole('cell'))).map((t) => Number(t.replace(/\s/g, '').replace(',', '.').replace('−', '-')));
  // Prostokąt 300 × 500, 4⌀20 na dole i 2⌀12 na górze, α_e = 200/32,8.
  const [x1, x2] = await wiersz('Strefa ściskana');
  expect([x1, x2]).toEqual([25.7, 12.7]);
  const [s1, s2] = await wiersz('Stal');
  expect(s2! / s1!).toBeGreaterThan(4);
  expect(await wiersz('Beton rozciągany')).toEqual([expect.any(Number), 0]);
  await expect(page.getByText(/jest większy od M/)).toContainText(/w fazie\sII\.$/);
  await wpisz(page.getByRole('textbox', { name: 'Miejsce od lewej, m' }), '0,3');
  await expect(page.getByText(/jest mniejszy od M/)).toContainText(/w fazie\sI\.$/);
});

test('gdy faz nie ma czego porównać, zostaje jedno zdanie, a punkt działa dalej', async ({ page }) => {
  await page.goto('/');
  await otworzGrupe(page, 'Obciążenia');
  await page.getByRole('button', { name: /^Słup na belce/ }).click();
  await dane(page).getByRole('combobox', { name: 'Kierunek' }).click();
  await page.getByRole('option', { name: 'Pod kątem' }).click();
  await zamknijGrupe(page);
  await page.getByRole('slider', { name: 'Miejsce przekroju' }).press('Enter');
  await pokazWPrzekroju(page, 'Faza I i II');
  await expect(page.getByText('Fazy porównujemy przy zginaniu w pionie')).toBeVisible();
  await pokazWPrzekroju(page, 'Naprężenia w punkcie');
  // Belka zgina się też w bok, więc σ zależy od położenia punktu w poprzek.
  await wpisz(page.getByRole('textbox', { name: 'Punkt w prawo od osi, mm' }), '100');
  const zPrawej = await rysunek(page).getAttribute('aria-label');
  await wpisz(page.getByRole('textbox', { name: 'Punkt w prawo od osi, mm' }), '-100');
  await expect(rysunek(page)).not.toHaveAttribute('aria-label', zPrawej!);
});

test('pasek od 320 do 560 px: nic nie wystaje i punkt dalej da się chwycić', async ({ page }) => {
  test.skip(page.viewportSize()!.width < 1000, 'Na telefonie panel ma szerokość ekranu.');
  await otworz(page, 'Naprężenia w punkcie', '0,4');
  const krawedz = page.getByRole('separator', { name: 'Szerokość szczegółów' });
  await krawedz.press('Home');
  for (const szerokosc of [320, 384, 448, 512, 560]) {
    await expect(krawedz).toHaveAttribute('aria-valuenow', String(szerokosc));
    for (const co of ['Faza I i II', 'Naprężenia w punkcie'] as const) {
      await pokazWPrzekroju(page, co);
      const wystaje = await page.getByRole('complementary', { name: 'Szczegóły' }).evaluate(async (pasek) => {
        await new Promise((gotowe) => { requestAnimationFrame(() => requestAnimationFrame(gotowe)); });
        const { left, right } = pasek.getBoundingClientRect();
        return [...pasek.querySelectorAll('svg text, input, button, td, th, p')].flatMap((e) => {
          const r = e.getBoundingClientRect();
          return r.width > 1 && (r.right > right + 0.5 || r.left < left - 0.5) ? [e.textContent || e.tagName] : [];
        });
      });
      expect.soft(wystaje, `${co}, ${szerokosc} px`).toEqual([]);
    }
    await wpisz(wysokosc(page), '100');
    await przeciagnij(page, punkt(page), 0, -20);
    expect.soft(Number(await wysokosc(page).inputValue()), `${szerokosc} px`).toBeGreaterThan(130);
    await krawedz.press('Shift+ArrowLeft');
  }
});
